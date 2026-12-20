// Visible motion under normal keyboard input. One camera placement before
// each run. No direct frame stepping and no positions written during travel.
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {makeProject} from '../src/project.js';
import {inspector} from '../src/survey.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const [dir='dist',out='playtest/expedition']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const server=await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:process.env.D3D?
  ['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']});
const flights=[
  {theme:'snowmelt',seed:66107,position:[110,248,208],target:[110,247,38],speed:162,goal:10200},
  {theme:'estuary',seed:8131,position:[-790,104,110],target:[-580,104,110],speed:62,goal:1810}
];
try{
  for(const f of flights){
    const name=path.join(out,f.theme),log={...f,samples:[],errors:[]};
    const project=makeProject(f.theme,f.seed);
    const start=f.position,end=f.target.map((x,i)=>start[i]+(x-start[i])*f.goal/Math.hypot(...f.target.map((v,j)=>v-start[j])));
    const chunks=Math.ceil(f.goal/880);
    const point=t=>start.map((v,i)=>v+t*(end[i]-v));
    log.preflight=Array.from({length:chunks},(_,i)=>inspector(project).path([point(i/chunks),point((i+1)/chunks)]));
    log.refined=log.preflight.map((s,i)=>s.clear?s:inspector(project).path([point(i/chunks),point((i+1)/chunks)],3.2,.25));
    const context=await browser.newContext({locale:'zh-CN',viewport:{width:1100,height:660},recordVideo:{dir:out,size:{width:1000,height:600}}});
    const page=await context.newPage(),video=page.video();
    page.on('pageerror',e=>log.errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')log.errors.push(m.text().slice(0,160))});
    const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending,null,{timeout:60000});
    const write=()=>fs.writeFileSync(name+'.json',JSON.stringify(log,null,2));
    try{
      await page.goto(server.url+'/?world='+f.theme+'&seed='+f.seed);await ready();
      await page.evaluate(({speed,position,target})=>{
        v2w.change({...v2w.project,rules:{...v2w.project.rules,speed}});
        v2w.pose('flight',{mode:'flight',position,target,cut:30});
      },f);
      await ready();
      await page.waitForTimeout(500);
      await page.keyboard.down('w');
      const startTime=performance.now();
      let mark=0;
      while(performance.now()-startTime<190000){
        await page.waitForTimeout(330);
        const a=await page.evaluate(()=>{
          const {position,loaded,unloaded,near,hits,stalls,frames,bytes}=v2w.stats;
          return {position,loaded,unloaded,near,hits,stalls,frames,bytes};
        });
        const distance=Math.hypot(...a.position.map((v,k)=>v-f.position[k]));
        log.samples.push({...a,distance,seconds:(performance.now()-startTime)/1000});
        if(distance>=mark){
          console.log(f.theme,Math.round(distance),a.hits,a.stalls);write();
          await page.screenshot({path:name+'-'+mark+'.jpg',quality:90});mark+=f.goal>5000?2000:400;
        }
        if(distance>=f.goal||a.hits>0)break;
      }
      await page.keyboard.up('w');await ready();
      const last=log.samples.at(-1);
      assert.equal(last.hits,0);assert.ok(last.distance>=f.goal);assert.deepEqual(log.errors,[]);
      assert.ok(log.refined.every(s=>s.clear),'Unresolved preflight');
      log.pass=true;
    }catch(e){log.errors.push(e.message);log.pass=false;process.exitCode=1}
    finally{write();await context.close();await video.saveAs(name+'.webm')}
  }
}finally{await browser.close();await server.close()}
