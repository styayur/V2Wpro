import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {analyzeFiles} from '../src/scene-input.js';
import {searchSemantic} from '../src/semantic-study.js';
import {compileSemantic} from '../src/semantic.js';
import {geometryRules} from '../src/project.js';
import {geography} from '../stream/index.js';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';

const [input,out,budget='4',seed='8131',site]=process.argv.slice(2);
if(!input||!out)throw Error('node tools/toposemantics.js INPUT NEW_DIRECTORY [1..8] [SEED] [BUILT_SITE]');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.mkdirSync(out);
const save=(name,value)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(value,null,2)+'\n',{flag:'wx'});
function fingerprint(p){
  const h=createHash('sha256');
  const cells=new Set(p.rules.plan.map(a=>[Math.floor(a.x/220),Math.floor(a.z/220)].join(',')));
  for(const g of p.rules.galleries??[]){
    for(let i=Math.floor(g.x0/220);i<=Math.floor(g.x1/220);i++)
      for(let j=Math.floor((g.z0-12)/220);j<=Math.floor((g.z1+12)/220);j++)cells.add(i+','+j);
  }
  for(const {from,to} of p.rules.paths??[]){
    const [a,b]=[from,to].map(id=>p.rules.plan.find(o=>o.id===id));
    const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/8);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n;
      cells.add(Math.floor((a.x+(b.x-a.x)*t)/220)+','+Math.floor((a.z+(b.z-a.z)*t)/220));
    }
  }
  for(const key of [...cells].sort()){
    const [x,z]=key.split(',').map(Number);
    const tile=geography(p.theme,p.seed,x,z,geometryRules(p.rules));
    h.update(key);h.update(tile.positions);h.update(tile.colors);h.update(tile.liquid);
  }
  return h.digest('hex');
}
async function play(best){
  const server=await serve(site);
  let browser;
  try{
    browser=await chromium.launch({channel:'chromium',args:process.env.D3D?['--use-angle=d3d11','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']});
    const ctx=await browser.newContext({viewport:{width:960,height:600},recordVideo:{dir:out,size:{width:800,height:500}}});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(server.url+'/?lang=en');
    const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending,null,{timeout:90000});
    await ready();
    await page.click('#browse');await page.click('#import');
    await page.setInputFiles('#menu input[type=file]',path.resolve(out,'project.json'));
    await page.waitForFunction(()=>window.v2w?.project.sources.some(s=>s.kind==='semantic'));
    await ready();
    const same=await page.evaluate(p=>JSON.stringify(v2w.project.rules)===JSON.stringify(p.rules)&&
      v2w.project.seed===p.seed&&v2w.project.theme===p.theme,best.project);
    if(!same)throw Error('Import identity mismatch');
    await page.screenshot({path:path.join(out,'start.png')});
    for(const [i,g] of (best.metrics.galleries??[]).entries()){
      const [x,y,z]=g.corridor.tightest;
      const a=best.project.rules.galleries[i];
      await page.evaluate(({x,y,z,a})=>{
        v2w.pose('flight',{mode:'flight',position:[a.x1-65,y,z],target:[a.x0+15,y,z],cut:200});
      },{x,y,z,a});
      await ready();
      await page.screenshot({path:path.join(out,'gallery-'+i+'.png')});
    }
    await page.evaluate(()=>v2w.pose('flight'));
    await ready();
    const sample=()=>page.evaluate(()=>{
      const {frames,hits,position,loaded,stalls,tiles,bytes}=v2w.stats;
      return {frames,hits,position,loaded,stalls,tiles,bytes};
    });
    const before=await sample();
    await page.keyboard.down('w');await page.waitForTimeout(3600);await page.keyboard.up('w');
    await ready();
    const after=await sample();
    await page.screenshot({path:path.join(out,'flight.png')});
    const video=page.video();await ctx.close();
    await video.saveAs(path.join(out,'tour.webm'));await video.delete();
    const distance=Math.hypot(...after.position.map((n,k)=>n-before.position[k]));
    const pass=distance>5&&after.frames>before.frames&&!errors.length&&after.hits===before.hits;
    save('browser',{version:browser.version(),before,after,distance,errors,pass});
    if(!pass)throw Error('Browser traversal failed');
  }finally{await browser?.close();server.close()}
}
try{
  const start=performance.now(),d=analyzeFiles([input,...process.argv.slice(7)],Number(seed));
  save('semantic',d);
  const r=searchSemantic(d,Number(budget));
  save('candidates',r.history);
  const summary={version:r.version,budget:r.budget,selected:r.best?.index??null,
    scores:r.history.map(({score,failures})=>({score,failures})),milliseconds:performance.now()-start,
    heap:process.memoryUsage().heapUsed,browser:'NOT_VERIFIED'};
  if(!r.best){save('result',summary);throw Error('No eligible plan')}
  const p=r.best.project;
  save('project',p);
  summary.digest=fingerprint(p);
  summary.replayed=summary.digest===fingerprint(compileSemantic(r.best.doc).project);
  if(!summary.replayed)throw Error('Replay mismatch');
  if(site){await play(r.best);summary.browser='PASS'}
  save('result',summary);
  console.log(JSON.stringify(summary));
}catch(e){
  const error={version:'v2w-study/1',failure:e.message};
  save('failure',error);console.error(JSON.stringify(error));process.exitCode=1;
}
