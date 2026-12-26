// Browser clock, user inputs and diagnostics only. One continuous run per directory.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {serve} from '../src/server.js';
const [dir,world,seed,out,goal='1100']=process.argv.slice(2);
const build=JSON.parse(fs.readFileSync(path.join(dir,'build-info.json')));
const production=build.version==='0.18.0'&&!build.experiment;
if(production){
  assert.equal(build.sourceCommit,'2de63391af87535e1068ff553feb0f05a7b8a67e');
  assert(!build.dirty);
  assert.equal(build.provider,'v2w-stream/0.9.1');
  assert.equal(build.streamEngine,'jielliuq/0.7.0');
}
const host=await serve(dir);
if(process.env.REVIEW_HEAD){
  assert(!process.env.FUSION_PROJECT&&!build.dirty);
  assert.match(process.env.REVIEW_HEAD,/^[0-9a-f]{40}$/);
  assert.equal(build.sourceCommit,process.env.REVIEW_HEAD);
  assert.equal(build.experiment,'convergence');
  assert.equal(build.provider,'v2w-stream/0.9.1');
  assert.equal(build.streamEngine,'jielliuq/0.7.0');
}else if(process.env.FUSION_PROJECT){
  const {createHash}=await import('node:crypto');
  const bytes=fs.readFileSync(process.env.FUSION_PROJECT);
  assert.equal(build.experiment,'semantic-fusion');
  assert.equal(build.project,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(JSON.parse(bytes).theme,world);
  assert.equal(JSON.parse(bytes).seed,Number(seed));
}else assert(!build.experiment);

const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
fs.mkdirSync(out,{recursive:true});
const context=await browser.newContext({viewport:{width:960,height:600},locale:'zh-CN',
  ...(process.env.RECORD?{recordVideo:{dir:out,size:{width:800,height:500}}}:{})});
const page=await context.newPage(),keys=[],rows=[],errors=[];
const result={build,world,seed,goal,keys,rows,errors,clock:'browser real time',pass:false};
const save=()=>fs.writeFileSync(path.join(out,'run.json'),JSON.stringify(result));
page.on('pageerror',err=>errors.push(err.message));
const sample=()=>page.evaluate(()=>{
  const s=window.__SKIMMER_SCRAPER__.snapshot();
  const {activeChunks,generatedTotal,retiredTotal,bvhCount,rebaseCount,coverageComplete,maxLoadedChunks}=s.streaming;
  return {t:s.runTime,p:s.position,v:s.velocity,speed:s.speed,mode:s.mode,engine:s.motion.engine,
    phase:s.glide.phase,n:s.glide.normal,clearance:s.surfaceDistance,impacts:s.shieldImpacts,
    buffering:s.buffering,activeChunks,generatedTotal,retiredTotal,bvhCount,rebaseCount,coverageComplete,maxLoadedChunks};
});
const key=async(k,action='press')=>{keys.push({t:(await sample()).t,k,action});await page.keyboard[action](k)};
const shot=name=>page.screenshot({path:path.join(out,name+'.jpg'),quality:88});
try{
  await page.goto(host.url+'/?theme=v2w091-'+world+'&seed='+seed+(production?'&gen=4':''));
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__?.snapshot().ready,null,{timeout:90000});
  const entry=result.entry=await sample();console.log(entry);
  if(build.experimentalEngine)assert.equal(build.experimentalEngine,'jielliuq/0.7.0');
  assert.equal(entry.engine,build.streamEngine??build.experimentalEngine??'jielliuq/0.6.0');
  await page.click('#start-button');await page.evaluate(()=>document.activeElement.blur());
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().runTime>0);
  await key('Space');
  const fast=process.env.BOOST_TURN==="1";
  let stage=0;
  let previous=entry,contact=0,started=false,released=0,mark=100,misses=0,progress=performance.now();
  for(;;){
    const s=await sample(),dt=s.t-previous.t;
    const d=Math.hypot(s.p.x-previous.p.x,s.p.y-previous.p.y,s.p.z-previous.p.z);
    if(dt>0)progress=performance.now();
    if(started&&!released&&s.phase!=='GLIDING')misses++;
    if(s.phase==='GLIDING'){
      started=true;
      if(previous.phase==='GLIDING'&&dt>0&&dt<.6&&d<=dt*125&&s.rebaseCount===previous.rebaseCount)contact+=d;
    }
    rows.push({...s,contact});previous=s;
    if(s.impacts||s.mode!=='running'||s.t>185||performance.now()-progress>5000||misses>4||(!started&&s.t>4))break;
    if(fast&&started&&!released){
      if(!stage&&s.t>1.6){await key('Shift','down');stage++}
      if(stage===1&&s.t>3||stage===2&&s.t>4.1){
        const k=stage===1?'e':'q';
        keys.push({t:s.t,k,action:'press',delay:55});
        await page.keyboard.press(k,{delay:55});stage++;
      }
      if(stage===3&&s.t>7){await key('Shift','up');stage++}
    }
    if(contact>=mark){console.log(s.t,s.phase,contact,s.p,s.generatedTotal);await shot('at-'+mark);save();mark+=1000}
    if(contact>=Number(goal)&&!released){await key('Space');released=s.t}
    if(released&&s.t>released+1.2)break;
    await page.waitForTimeout(released?24:75);
  }
  Object.assign(result,{misses,contact,released,waits:rows.filter(s=>s.buffering).length});
  console.log(rows.at(-1));
  await shot('end');
  assert.ok(!misses&&released&&contact>=Number(goal));
  assert.ok(rows.some(r=>r.phase==='DETACHING')&&rows.at(-1).phase==='FLIGHT');
  assert.ok(rows.every(s=>s.engine===entry.engine&&s.activeChunks<=41&&!s.impacts)&&rows.at(-1).retiredTotal>0);
  assert.deepEqual(errors,[]);result.pass=true;
}catch(e){errors.push(e.message);throw e}
finally{save();const v=page.video();await context.close();if(v)await v.saveAs(path.join(out,'flight.webm'));await browser.close();host.close()}
