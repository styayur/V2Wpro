// Run from the repository. Use the stock Pages client or a locally served stock build.
// Default timing uses Playwright clock. REAL_BOWL runs with actual browser timing.
const realtime=process.env.REAL_BOWL==='1';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {makeKineticWorld,compileKineticWorld} from '../src/kinetic-world.js';
import {createKineticIndex,inspectKineticWorld,neutralProjection} from '../src/motion-analysis.js';
import {exportExchange} from '../src/exchange.js';
import {serve} from '../src/server.js';
const feedback=process.env.BOWL_FEEDBACK;
const paired=process.env.EXIT_PAIRS==='1';
if(paired&&(!realtime||feedback))throw Error('Paired exits require REAL_BOWL without relief feedback');
if(feedback&&!realtime)throw Error('Feedback requires real clock');
const [out,address='https://styayur.github.io/Skimmer-Scraper/']=process.argv.slice(2);
const server=paired?await serve(address):null;
const site=server?server.url+'/':address;
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
const original=[79757,140053,490033,490037,490043];
const extra=[361501,738247,891071,112193,621413];
for(const seed of paired?[...original,...extra]:original)for(const profile of realtime&&!paired?['cruise']:['cruise','boost'])for(const relief of paired?[1]:feedback?[.7,.55,.4]:[1,.4]){
  let correction;
  if(feedback){
    const prev=relief===.7?1:relief===.55?.7:.55;
    const file=(prev===1?feedback:out)+'/'+[seed,profile,prev,.45].join('-')+'.json';
    if(!fs.existsSync(file))continue;
    const observed=JSON.parse(fs.readFileSync(file));
    assert(observed.seed===seed&&observed.profile===profile&&observed.relief===prev&&observed.fraction===.45&&
      observed.active&&observed.release&&observed.realtime&&observed.origin!==undefined&&observed.measured[1].seconds===1);
    if(!observed.measured[1].impacts)continue;
    correction={from:observed.id,reason:'observed 1 s impact',property:'kineticRecipe.relief',before:prev,after:relief};
  }
  const w=makeKineticWorld('bowl',seed,profile,2);
  w.extensions.kineticRecipe.relief=relief;
  const c=compileKineticWorld(w),index=createKineticIndex(c);
  const edge=inspectKineticWorld(c,index).edges.find(e=>e.id==='study');
  const bytes=Buffer.from(exportExchange(w));
  for(const fraction of paired?[.45,.65,.8]:realtime?[.45]:[.45,.65,.85])
  for(const turn of paired?['straight','right']:['straight'])
  for(const assisted of paired?[false,true]:[false]){
    const file=out+'/'+[seed,profile,relief,fraction,...(paired?[turn,Number(assisted)]:[])].join('-')+'.json';
    if(fs.existsSync(file))continue;
    const startPrediction=performance.now();
    const predicted=neutralProjection(edge.samples,fraction,index,c.profile);
    const forecastMs=performance.now()-startPrediction;
    // Feed-forward pilot only. Hold a climb through the predicted impact
    // window if swept tangent clearance is below the radius plus 1 m.
    const climb=assisted&&predicted.some(h=>h.margin<=1);
    const i=edge.samples.findIndex(s=>s.s>=edge.length*fraction);
    const a=edge.samples[i-1],b=edge.samples[i];
    const target=a.position[2]+(b.position[2]-a.position[2])*(edge.length*fraction-a.s)/(b.s-a.s);
    const page=await browser.newPage({viewport:{width:640,height:400}});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    if(!realtime)await page.clock.install();
    const advance=ms=>realtime?page.waitForTimeout(ms):page.clock.runFor(ms);
    await page.goto(site+'?seed=334458&gen=2');
    await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__?.snapshot().ready);
    const build=await page.evaluate(async()=>await (await fetch('build-info.json')).json());
    await page.keyboard.press('u');
    const lib=page.locator('#local-world-library');
    if(!await lib.evaluate(el=>el.open))await lib.locator(':scope > summary').click();
    await page.locator('#local-world-file').setInputFiles({name:'study.glb',mimeType:'model/gltf-binary',buffer:bytes});
    await page.click('#local-world-analyze');await page.waitForSelector('#local-world-config');
    await page.uncheck('#local-world-save');await page.click('#local-world-apply');
    await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().localWorld);
    const id=await page.evaluate(()=>window.__SKIMMER_SCRAPER__.snapshot().localWorld.manifest.id);
    assert.equal(id,digest(bytes));
    const snap=()=>page.evaluate(()=>{
      const g=window.__SKIMMER_SCRAPER__,s=g.snapshot(),hit=g.surface(s.position,90);
      return {t:s.runTime,p:s.position,v:s.velocity,speed:s.speed,att:s.attitude,phase:s.glide.phase,
        n:s.glide.normal,clearance:hit?.distance??null,impacts:s.shieldImpacts,engine:s.motion.engine};
    });
    const title=await snap();
    if(!realtime)await page.clock.pauseAt(await page.evaluate(()=>Date.now()+750));
    await page.locator('#start-button').focus();await page.keyboard.press('Enter');
    await page.evaluate(()=>document.activeElement.blur());
    const entry=await snap(),rows=[entry];
    // In real time focus/Enter/blur can already consume several frames.
    // Use the title spawn as the origin and record the first detach sample.
    const origin=realtime?title.p.z:entry.p.z;
    if(realtime)assert(title.t===0&&Math.abs(entry.p.z-origin)<25);
    if(profile==='boost')await page.keyboard.down('Shift');
    await advance(256);await page.keyboard.press('Space');
    let before;
    for(let k=0;k<160;k++){
      const s=await snap();rows.push(s);
      const remaining=target+82-(s.p.z-origin);
      if(remaining<=s.speed*.008){before=s;break}
      await advance(remaining>15?96:realtime?3:16);
    }
    assert(before,JSON.stringify([entry,rows.at(-1)]));
    if(profile==='boost')await page.keyboard.up('Shift');
    const active=before.phase==='GLIDING';
    if(active)await page.keyboard.press('Space');
    if(active&&climb)await page.keyboard.down('s');
    if(active&&turn==='right')await page.keyboard.down('e');
    const tail=[];
    for(let k=0;k<(realtime?180:65);k++){
      await advance(16);tail.push(await snap());
      if(realtime&&tail.at(-1).t-before.t>=1.08)break;
    }
    if(realtime)assert(tail.at(-1).t-before.t>=1);
    const measured=predicted.map(({seconds})=>{
      const window=[before,...tail.filter(r=>r.t-before.t<=seconds+1e-6)];
      const margin=Math.min(...window.map(r=>r.clearance??90))-c.profile.hullRadius;
      return {seconds,margin,impacts:window.at(-1).impacts-before.impacts,lastTime:window.at(-1).t-before.t};
    });
    const release=tail.some(r=>r.phase==='DETACHING');
    const offset=before.p.z-origin-82-target;
    const detach=tail.find(s=>s.phase==='DETACHING');
    const firstDetachedOffset=detach?detach.p.z-origin-82-target:null;
    const record={...(paired?{assisted,turn,climb,forecastMs,held:extra.includes(seed)}:{}),correction,realtime,origin,firstDetachedOffset,seed,profile,relief,fraction,target,offset,id,build,site,predicted,active,release,measured,errors,rows,tail};
    fs.writeFileSync(file,JSON.stringify(record));
    if(feedback){
      assert(active&&release);
      fs.writeFileSync(file+'.world',JSON.stringify(w,null,2));
    }
    console.log(seed,profile,relief,fraction,offset,before.phase,release,measured[1].impacts,before.engine);
    assert.deepEqual(errors,[]);
    await page.close();
  }
}
}finally{await browser.close();server?.close()}
