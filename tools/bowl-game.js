// Run from the repository. Use the stock Pages client or a locally served stock build.
// The Playwright clock fixes input timing. This is not a real-time flight.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {makeKineticWorld,compileKineticWorld} from '../src/kinetic-world.js';
import {createKineticIndex,inspectKineticWorld,neutralProjection} from '../src/motion-analysis.js';
import {exportExchange} from '../src/exchange.js';
const [out,site='https://styayur.github.io/Skimmer-Scraper/']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
for(const seed of [79757,140053,490033,490037,490043])for(const profile of ['cruise','boost'])for(const relief of [1,.4]){
  const w=makeKineticWorld('bowl',seed,profile,2);
  w.extensions.kineticRecipe.relief=relief;
  const c=compileKineticWorld(w),index=createKineticIndex(c);
  const edge=inspectKineticWorld(c,index).edges.find(e=>e.id==='study');
  const bytes=Buffer.from(exportExchange(w));
  for(const fraction of [.45,.65,.85]){
    const file=out+'/'+[seed,profile,relief,fraction].join('-')+'.json';
    if(fs.existsSync(file))continue;
    const predicted=neutralProjection(edge.samples,fraction,index,c.profile);
    const i=edge.samples.findIndex(s=>s.s>=edge.length*fraction);
    const a=edge.samples[i-1],b=edge.samples[i];
    const target=a.position[2]+(b.position[2]-a.position[2])*(edge.length*fraction-a.s)/(b.s-a.s);
    const page=await browser.newPage({viewport:{width:640,height:400}});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.clock.install();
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
    await page.clock.pauseAt(await page.evaluate(()=>Date.now()+750));
    await page.locator('#start-button').focus();await page.keyboard.press('Enter');
    await page.evaluate(()=>document.activeElement.blur());
    const entry=await snap(),rows=[entry];
    if(profile==='boost')await page.keyboard.down('Shift');
    await page.clock.runFor(256);await page.keyboard.press('Space');
    let before;
    for(let k=0;k<160;k++){
      const s=await snap();rows.push(s);
      const remaining=target+82-(s.p.z-entry.p.z);
      if(remaining<=s.speed*.008){before=s;break}
      await page.clock.runFor(remaining>15?96:16);
    }
    assert(before,JSON.stringify([entry,rows.at(-1)]));
    if(profile==='boost')await page.keyboard.up('Shift');
    const active=before.phase==='GLIDING';
    if(active)await page.keyboard.press('Space');
    const tail=[];
    for(let k=0;k<65;k++){await page.clock.runFor(16);tail.push(await snap())}
    const measured=predicted.map(({seconds})=>{
      const window=[before,...tail.filter(r=>r.t-before.t<=seconds+1e-6)];
      const margin=Math.min(...window.map(r=>r.clearance??90))-c.profile.hullRadius;
      return {seconds,margin,impacts:window.at(-1).impacts-before.impacts,lastTime:window.at(-1).t-before.t};
    });
    const release=tail.some(r=>r.phase==='DETACHING');
    const offset=before.p.z-entry.p.z-82-target;
    const record={seed,profile,relief,fraction,target,offset,id,build,site,predicted,active,release,measured,errors,rows,tail};
    fs.writeFileSync(file,JSON.stringify(record));
    console.log(seed,profile,relief,fraction,offset,before.phase,release,measured[1].impacts,before.engine);
    assert.deepEqual(errors,[]);
    await page.close();
  }
}
}finally{await browser.close()}
