// Wall-clock tests. No Playwright clock, fixed-step substitution or hidden
// teleport during a continuous leg. Time without verified movement is excluded.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import path from 'node:path';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {themes as legacy,geoThemes} from '../stream/index.js';
const themes=process.env.GEOGRAPHY?[...geoThemes,...legacy]:legacy;
const [dir='dist',profile='mixed',duration='3600',out='playtest/'+profile+'.json']=process.argv.slice(2);
assert.ok(['continuous','mixed'].includes(profile));
const seconds=Number(duration);
assert.ok(Number.isFinite(seconds)&&seconds>0&&seconds<=86400);
fs.mkdirSync(path.dirname(out),{recursive:true});
const site=await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:['--enable-precise-memory-info',
  ...(process.env.D3D?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'])]});
const page=await browser.newPage({viewport:{width:960,height:600}});
const errors=[],samples=[];
const report={profile,seconds,themes,started:new Date().toISOString(),browser:browser.version(),
  manifest:Object.fromEntries(['app.js','terrain-worker.js'].map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(dir,f))).digest('hex')])),samples,errors};
const log=()=>fs.writeFileSync(out,JSON.stringify(report,null,2));
page.on('pageerror',err=>errors.push(err.message));
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))});
page.on('crash',()=>errors.push('browser crash'));
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending,null,{timeout:60000});
// Capture the pending count and residency in one browser task. While W
// is held, crossing a seam can start a new batch between two CDP requests.
const snap=async()=>{
  const handle=await page.waitForFunction(()=>{
  if(v2w.stats.pending)return false;
  const {frames,loaded,unloaded,bytes,peakBytes,reused,pooledBytes,groupBytes,tiles,near,hits,stalls,geometries,
    position,dt,scale,contextRestores,workerRestarts}=v2w.stats;
  const ms=dt.slice(1).sort((a,b)=>a-b);
  return {pending:v2w.stats.pending,theme:v2w.project.theme,seed:v2w.project.seed,frames,loaded,unloaded,bytes,peakBytes,
    reused,pooledBytes,groupBytes,tiles,near,hits,stalls,geometries,position,scale,contextRestores,workerRestarts,
    p50:ms[Math.floor(ms.length*.50)],p99:ms[Math.floor(ms.length*.99)],
    worker:v2w.stats.worker,blocked:window.blocked,software:v2w.stats.software,
    p95:ms[Math.floor(ms.length*.95)],heap:performance.memory.usedJSHeapSize};
  },null,{timeout:60000});
  try{return await handle.jsonValue()}finally{await handle.dispose()}
};
try{
  await page.goto(site.url);await ready();
  report.gpu=await page.evaluate(()=>{
    window.blocked={count:0,ms:0,max:0};
    new PerformanceObserver(list=>{for(const e of list.getEntries()){
      blocked.count++;blocked.ms+=e.duration;blocked.max=Math.max(blocked.max,e.duration)
    }}).observe({type:'longtask'});
    const gl=document.querySelector('canvas').getContext('webgl2');
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  const begin=performance.now();
  let valid=0,travel=0,i=0,last,held=false;
  while(valid<seconds){
    const uninterrupted=profile==='continuous'||valid<Math.min(1800,seconds/2);
    const switchWorld=!held||!uninterrupted;
    const speed=[102,180,66,116,34][i%5],boost=i%4===1;
    if(switchWorld){
      if(held)await page.keyboard.up('w');
      const theme=uninterrupted?0:i%themes.length;
      await page.click('#browse');await page.locator('.slot button').nth([...legacy,...geoThemes].indexOf(themes[theme])).click();
      await page.waitForFunction(t=>v2w.project.theme===t,themes[theme]);await ready();
      await page.evaluate(({i,seed})=>{
        const {project}=v2w;
        v2w.change({...project,seed},true);
        const x=(i%2===0?-1:1)*(i+1)*3500+108;
        const z=(i%4<2?1:-1)*i*1207+95;
        const angle=i*2.399963229728653+.34;
        // A horizontal, unobstructed leg high above solid ground. Collision
        // and near-cell coverage remain enabled at all times.
        v2w.pose('flight',{mode:'flight',position:[x,775,z],target:[x+60*Math.sin(angle),775,z-60*Math.cos(angle)],cut:120});
      },{i,seed:[16838,507816,0,4294967295,12345,19,997][i%7]});
      await ready();
      last=await snap();
      await page.keyboard.down('w');held=true;
    }
    await page.evaluate(s=>{
      v2w.change({...v2w.project,rules:{...v2w.project.rules,speed:s}});
      v2w.stats.dt.length=0;
    },speed);
    if(boost)await page.keyboard.down('Space');
    const side=i%3===0?'d':i%3===2?'a':null;
    if(side)await page.keyboard.down(side);
    const tick=performance.now();
    await page.waitForTimeout(Math.min(uninterrupted?15000:10000,Math.max(2000,(seconds-valid)*1000)));
    if(side)await page.keyboard.up(side);
    if(boost)await page.keyboard.up('Space');
    await ready();
    const now=await snap(),elapsed=(performance.now()-tick)/1000;
    const distance=Math.hypot(...now.position.map((x,k)=>x-last.position[k]));
    const active=Math.min(elapsed,uninterrupted?15:10);
    assert.ok(now.frames>last.frames&&distance>active*speed*.1,'No measurable displacement');
    valid+=active;travel+=distance;
    const sample={i,uninterrupted,speed,boost,side,elapsed,active,distance,travel,valid,...now};
    samples.push(sample);last=now;
    assert.equal(now.pending,0);assert.equal(now.tiles,81);assert.equal(now.loaded-now.unloaded,81);assert.equal(now.near,9);
    assert.ok(now.peakBytes<=48*1048576&&now.pooledBytes<=2097152&&now.geometries<=90);
    assert.ok(now.heap<256*1048576);
    assert.deepEqual(errors,[]);
    Object.assign(report,{observedSeconds:(performance.now()-begin)/1000,verifiedSeconds:valid,travel});
    log();
    console.log(++i,Math.floor(valid),Math.round(travel),now.loaded,now.unloaded,now.heap,now.p95);
  }
  await page.keyboard.up('w');await ready();
  report.finished=new Date().toISOString();report.pass=true;
} catch(e){report.pass=false;errors.push(e.message);throw e}
finally{log();await browser.close();site.close()}
