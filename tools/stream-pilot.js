// Read game snapshots and send keyboard events. Record build provenance.
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {serve} from '../src/server.js';
const [dir,theme,seed,out,meters='10300']=process.argv.slice(2);

const build=JSON.parse(fs.readFileSync(path.join(dir,'build-info.json')));
const engine=build.streamEngine??build.experimentalEngine??'jielliuq/0.6.0';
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
  const buf=fs.readFileSync(process.env.FUSION_PROJECT),p=JSON.parse(buf);
  assert.equal(build.experiment,'semantic-fusion');
  assert.equal(engine,'jielliuq/0.7.0');
  assert.equal(build.project,createHash('sha256').update(buf).digest('hex'));
  assert.equal(theme,'v2w091-'+p.theme);assert.equal(Number(seed),p.seed);
}else if(theme.startsWith('v2w091-'))assert(!build.experiment);
else assert.equal(build.experiment,'morphogenesis');
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']});
fs.mkdirSync(out,{recursive:true});
const save=name=>path.join(out,name);
const rec=!!process.env.RECORD;
const context=await browser.newContext({viewport:{width:960,height:600},locale:'zh-CN',...(rec?{recordVideo:{dir:out,size:{width:800,height:500}}}:{})});
const page=await context.newPage();
page.setDefaultTimeout(60000);
const shaft=theme==='v2w091-luminous-subterra';
const lateral=process.env.LATERAL==='1';
const weave=process.env.WEAVE==='1';
const sweep=process.env.SWEEP==='1';
const obs={shaft,lateral,theme,seed,build,weave,sweep,rows:[],keys:[],errors:[]};
const log=()=>fs.writeFileSync(save('observation.json'),JSON.stringify(obs));
page.on('pageerror',e=>obs.errors.push(e.message));
const sample=()=>page.evaluate(()=>{
  const s=window.__SKIMMER_SCRAPER__.snapshot();
  const {activeChunks,generatedTotal,retiredTotal,coverageComplete,bvhCount,rebaseCount}=s.streaming;
  return {t:s.runTime,...s.position,v:s.speed,phase:s.glide.phase,impacts:s.shieldImpacts,mode:s.mode,
    yaw:s.attitude.yaw,pitch:s.attitude.pitch,velocity:s.velocity,engine:s.motion.engine,buffering:s.buffering,
    activeChunks,generatedTotal,retiredTotal,coverageComplete,bvhCount,rebaseCount};
});
const input=async(k,act)=>{
  const s=await sample();obs.keys.push({t:s.t,k,act});await page.keyboard[act](k);
};
const shot=name=>page.screenshot({path:save(name+'.jpg'),quality:88});
try{
  await page.goto(host.url+'/?theme='+theme+'&seed='+seed+(production?'&gen=4':'&gen=3'));
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__?.snapshot().ready);
  const entry=obs.entry=await sample();
  console.log(entry);assert.equal(entry.engine,engine);
  await page.click('#start-button');await page.evaluate(()=>document.activeElement.blur());
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().runTime>0);
  await input('s','down');
  const start=performance.now();
  let stage=0,mark=1000,distance=0,prior=entry,advanced=start,nextTurn=0;
  while(performance.now()-start<280000){
    const s=await sample(),dt=s.t-prior.t;
    const length=Math.hypot(s.x-prior.x,s.z-prior.z);
    // A floating-origin shift is never counted as ground distance.
    if(length<=Math.max(1,dt*125)&&s.rebaseCount===prior.rebaseCount)distance+=length;
    if(dt>0)advanced=performance.now();
    prior=s;obs.rows.push({...s,distance});
    if(performance.now()-advanced>5000){console.log('Stalled',s.t,s.generatedTotal,s.retiredTotal);break}
    if(s.mode!=='running'||s.impacts||s.t>150)break;
    if(shaft){
      const remaining=s.z+330;
      if(stage===0&&s.pitch>1.435){await input('s','up');stage++}
      if(stage===1&&s.y>entry.y+385){await input('w','down');stage++}
      if(stage===2&&s.pitch<.14){await input('w','up');stage++}
      if(stage===3&&remaining<72){await input('w','down');stage++}
      if(stage===4&&s.pitch<-1.44){await input('w','up');stage++}
      if(stage===5&&s.y<entry.y+78){await input('s','down');stage++}
      if(stage===6&&s.pitch>-.135){await input('s','up');stage++}
      if(stage===7||s.t>32)break;
      await page.waitForTimeout(20);
      continue;
    }
    if(!stage&&s.pitch>.92){await input('s','up');stage++}
    if(stage===1&&s.t>2){await input('Shift','down');stage++}
    if(stage===2&&s.y>390){await input('w','down');stage++}
    if(stage===3&&s.pitch<.15){await input('w','up');stage++}
    // Observe yaw and aim at a meander within one column. Keep oblique,
    // two-axis boundary stress separate from this lower-churn route.
    if(weave&&stage>=4&&s.t>nextTurn){
      const target=110+51*Math.sin(distance/330);
      const error=s.velocity.x+.65*(s.x-target)-s.v*51/330*Math.cos(distance/330);
      if(Math.abs(error)>3){
        const k=error>0?'q':'e';
        await input(k,'down');
        await page.waitForTimeout(Math.max(68,Math.min(350,Math.abs(error)*19)));
        await input(k,'up');
      }
      nextTurn=s.t+.54;
      if(stage===4)stage=8;
    }
    if(!weave&&stage===4&&s.t>6.7){await input('e','down');stage++}
    if(stage===5&&(lateral?s.yaw<-1.475:s.t>(sweep?7.65:7.23))){await input('e','up');stage++}
    if(stage===6&&distance>3250){await input('q','down');stage++}
    if(stage===7&&s.yaw>(sweep?.31:.16)){await input('q','up');stage++}
    if(stage===8&&distance>6300){await input('Shift','up');stage++}
    if(stage===9&&distance>7900){await input('Shift','down');stage++}
    if(distance>=mark){
      console.log(s.t.toFixed(2),...[distance,s.x,s.y,s.z,s.pitch,s.yaw].map(n=>Math.round(n*100)/100),s.generatedTotal,s.retiredTotal);
      await shot('at-'+mark);log();mark+=1000;
    }
    if(distance>=Number(meters))break;
    await page.waitForTimeout(stage<6?23:130);
  }
  const end=obs.rows.at(-1);
  console.log('end',end.t,end.distance,end.impacts,end.generatedTotal,end.retiredTotal,end.y);
  await shot('end');
  assert.equal(end.impacts,0);assert.equal(end.mode,'running');
  if(shaft){
    assert.ok(stage===7&&obs.rows.some(s=>s.y>490)&&end.y<200&&end.z<-320);
  }else {
    assert.ok(end.distance>=Number(meters)&&end.retiredTotal>10);
    if(lateral)assert.ok(Math.abs(end.x-entry.x)>900);
  }
  assert.ok(obs.rows.every(s=>s.coverageComplete&&!s.buffering&&s.activeChunks<=41));
  assert.ok(obs.rows.every(r=>r.engine===engine));
  assert.deepEqual(obs.errors,[]);
  obs.pass=true;
}catch(e){obs.pass=false;obs.errors.push(e.message);throw e}
finally{
  log();const v=page.video();await context.close();
  try{if(v&&browser.isConnected())await v.saveAs(save('run.webm'))}
  finally{await browser.close();host.close()}
}
