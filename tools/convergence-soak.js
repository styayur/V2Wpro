// One browser and document, append-only clock records. A completed launch
// must have its own directory. Reject missing, suspended or stitched legs.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {spatialQuery} from '../src/spatial-query.js';
const [dir,out,duration='28800']=process.argv.slice(2);
const seconds=Number(duration);
assert(Number.isInteger(seconds)&&seconds>0&&seconds<=86400);
const manifest=JSON.parse(fs.readFileSync(dir+'/build-manifest.json'));
function integrity(){
  for(const [name,digest] of Object.entries(manifest.files))
    assert.equal(createHash('sha256').update(fs.readFileSync(dir+'/'+name)).digest('hex'),digest,name);
}
integrity();
fs.mkdirSync(out);
const server=await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:['--enable-precise-memory-info','--use-angle=d3d11','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:960,height:600}});
page.setDefaultTimeout(45000);
const errors=[];
const summary={seconds,started:new Date().toISOString(),browser:browser.version(),manifest,errors,edits:0,
  switches:0,intervals:0,verifiedMotionSeconds:0,travelM:0,wallSeconds:0,peakHeap:0,maxInterval:0,pass:false};
const start=performance.now();
let last=start;
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(summary,null,2));
function record(type,data){
  const now=performance.now(),dt=(now-last)/1000;
  last=now;
  summary.wallSeconds=(now-start)/1000;
  summary.maxInterval=Math.max(summary.maxInterval,dt);
  fs.appendFileSync(out+'/samples.jsonl',JSON.stringify({type,utc:new Date().toISOString(),
    wallSeconds:summary.wallSeconds,interval:dt,...data})+'\n');
  save();
  console.log(type,summary.intervals,Math.floor(summary.wallSeconds),Math.floor(summary.verifiedMotionSeconds),Math.floor(summary.travelM));
  assert(dt<120,'Unobserved gap');
}
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))});
page.on('crash',()=>errors.push('browser crash'));
browser.on('disconnected',()=>{if(!summary.finished){errors.push('browser disconnected');save()}});
const click=id=>page.locator('#'+id).click();
const ready=async()=> (await page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&!v2w.stats.lastFailure)).dispose();
async function close(){
  for(let i=0;i<5&&await page.isVisible('#menu');i++)await page.keyboard.press('Escape');
  assert(!await page.isVisible('#menu'));
}
const digest=()=>page.evaluate(()=>v2w.fingerprints());
async function snapshot(){
  await ready();
  const s=await page.evaluate(()=>{
    const {tiles,near,loaded,unloaded,hits,stalls,position,dt,frames,bytes,peakBytes,pooledBytes,reused,
      workerRestarts,contextRestores,scale,geometries,worker}=v2w.stats;
    const sorted=dt.slice(1).sort((a,b)=>a-b);
    return {theme:v2w.project.theme,tiles,near,loaded,unloaded,hits,stalls,position,frames,bytes,peakBytes,pooledBytes,
      workerRestarts,contextRestores,scale,geometries,reused,worker,heap:performance.memory.usedJSHeapSize,
      p95:sorted[Math.floor(sorted.length*.95)],origin:performance.timeOrigin};
  });
  assert.equal(s.origin,summary.origin);
  assert.equal(s.loaded-s.unloaded,81);
  assert(s.peakBytes<=48*1048576&&s.pooledBytes<=2097152&&s.geometries<=90&&s.heap<256*1048576);
  assert.deepEqual(errors,[]);
  summary.peakHeap=Math.max(summary.peakHeap,s.heap);
  return s;
}
async function load(file){
  await click('browse');await click('import');
  const name=JSON.parse(fs.readFileSync(file)).name;
  await page.setInputFiles('#menu input[type=file]',file);
  await page.locator('#menu').waitFor({state:'hidden'});
  await (await page.waitForFunction(n=>v2w.project.name===n,name)).dispose();
  await ready();summary.switches++;
}
async function edit(){
  await load('examples/fusion/basin/project.json');
  const before=await digest();
  await click('actions');await click('genesis');await click('edit-semantic');
  await page.selectOption('#semantic-object','n7');
  await page.fill('#semantic-w','52');await page.locator('#semantic-w').blur();
  await click('semantic-compile');await page.waitForSelector('#save-genesis');await ready();
  const changed=await digest();
  assert.notDeepEqual(changed,before);
  assert(await page.evaluate(()=>v2w.stats.rebuild.local));
  await click('undo');await ready();assert.deepEqual(await digest(),before);
  await click('redo');await ready();assert.deepEqual(await digest(),changed);
  await close();
  await click('actions');await click('exchange');
  const [download]=await Promise.all([page.waitForEvent('download'),click('export')]);
  const file=out+'/last-project.json';
  await download.saveAs(file);await download.delete();await close();
  await load('examples/fusion/citadel/project.json');
  record('switch',await snapshot());
  await load(file);
  const restored=await page.evaluate(()=>v2w.project);
  assert.equal(restored.rules.plan.find(o=>o.id==='n7').w,52);
  const q=spatialQuery(restored);
  const routes=restored.rules.galleries.map(g=>q.gallery(g.id,0,q.epoch));
  assert(routes.length===2&&routes.every(r=>r.clear));
  summary.edits++;
  record('edit-undo-redo-export-reload-navigation',{routes,...await snapshot()});
}
try{
  await page.goto(server.url);await ready();
  summary.origin=await page.evaluate(()=>performance.timeOrigin);
  summary.gpu=await page.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2');
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  record('start',await snapshot());
  for(let i=0;summary.verifiedMotionSeconds<seconds;i++){
    if(i%(seconds<120?1:60)===0){
      await edit();
      await page.evaluate(i=>{
        // The 780 m route hits a snowmelt ridge on leg 61. Keep the
        // endurance workload above the peaks with collision still on.
        const y=1250,x=110+i*32,z=145-i*47,a=i*2.399963;
        v2w.pose('flight',{mode:'flight',position:[x,y,z],target:[x+60*Math.sin(a),y,z-60*Math.cos(a)],cut:140});
      },i);
    }
    const before=await snapshot(),keys=['w'];
    if(i%4===1)keys.push('Space');
    if(i%3!==0)keys.push(i%3===1?'a':'d');
    await page.evaluate(()=>v2w.stats.dt.length=0);
    for(const key of keys)await page.keyboard.down(key);
    const begin=performance.now(),target=Math.min(15,seconds-summary.verifiedMotionSeconds);
    await page.waitForTimeout(target*1000);
    for(const key of keys)await page.keyboard.up(key);
    const elapsed=(performance.now()-begin)/1000;
    const after=await snapshot(),distance=Math.hypot(...after.position.map((v,j)=>v-before.position[j]));
    if(after.hits!==before.hits)record('impact',{keys,distance,elapsed,before,...after});
    assert(after.frames>before.frames&&distance>target*6&&elapsed<target+15);
    assert.equal(after.hits,before.hits);
    summary.intervals++;
    summary.travelM+=distance;
    summary.verifiedMotionSeconds+=Math.min(elapsed,target);
    record('flight',{keys,distance,elapsed,...after});
  }
  integrity();
  record('end',await snapshot());
  assert(summary.wallSeconds>=seconds);
  summary.pass=true;
}catch(e){errors.push(e.message);throw e}
finally{
  summary.finished=new Date().toISOString();save();
  try{await browser.close()}finally{server.close()}
}
