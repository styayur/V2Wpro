// Real game clock and keyboard events only. No state writes or frame stepping.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {readDiagnostic} from '../src/flight-diagnostic.js';
import {themes as legacy,geoThemes,geoEntry} from '../stream/index.js';
const themes=[...legacy,...geoThemes];
const [hostDir,folder,caseId,output,goalText='10100']=process.argv.slice(2);
const pin=JSON.parse(fs.readFileSync(path.join(folder,'pins.json')));
const [theme,seed]=({snowmelt:[3,66107],estuary:[4,8131],isles:[0,16838],silk:[1,507816],vault:[2,16838],return:[2,16838]})[caseId];
const goal=Number(goalText),file=path.join(folder,caseId+'.glb');
const digest=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
assert.equal(pin.pins[caseId].sha256,digest);
const host=await serve(hostDir),producer=await serve('dist');
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']});
fs.mkdirSync(output,{recursive:true});
const video=!!process.env.RECORD;
const context=await browser.newContext({locale:'zh-CN',viewport:{width:960,height:600},
  ...(video?{recordVideo:{dir:output,size:{width:800,height:500}}}:{})});
const page=await context.newPage();
const obs={caseId,seed,digest,host:pin.host,clock:'game real time',input:'browser keyboard',rows:[],keys:[],errors:[]};
page.on('pageerror',e=>obs.errors.push(e.message));
page.setDefaultTimeout(90000);
const save=()=>fs.writeFileSync(path.join(output,'pilot.json'),JSON.stringify(obs,null,2));
const shot=name=>page.screenshot({path:path.join(output,name+'.jpg'),quality:89});
const now=()=>page.evaluate(()=>{
  const s=window.__SKIMMER_SCRAPER__.snapshot();
  return {t:s.runTime,...s.position,v:s.speed,phase:s.glide.phase,impacts:s.shieldImpacts,mode:s.mode,
    yaw:s.attitude.yaw,pitch:s.attitude.pitch,velocity:s.velocity,clearance:s.surfaceDistance,engine:s.motion.engine};
});
const key=async(k,action='press')=>{
  const row=await now();
  obs.keys.push({time:row.t,phase:row.phase,k,action});
  await page.keyboard[action](k);
};
let recording;
try{
  await page.goto(host.url+'/?gen=3&seed=334458');
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__?.snapshot().ready);
  await page.keyboard.press('u');
  const lib=page.locator('#local-world-library');
  if(!await lib.evaluate(el=>el.open))await lib.locator(':scope > summary').click();
  await page.locator('#local-world-file').setInputFiles(file);
  await page.click('#local-world-analyze');await page.waitForSelector('#local-world-config');
  await page.uncheck('#local-world-save');await page.click('#local-world-apply');
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().localWorld);
  obs.entry=await now();
  console.log('Imported',obs.entry);
  assert.equal(obs.entry.engine,'jielliuq/0.6.0');
  if(theme>=3){
    const p=geoEntry(themes[theme]),offset=pin.pins[caseId].offset;
    for(const [i,key] of ['x','y','z'].entries())
      assert.ok(Math.abs(obs.entry[key]-p[i]-offset[i])<.25,'Host declined high entry on '+key);
  }
  if(theme<2)assert.ok((theme===1?obs.entry.x:obs.entry.z)>5300,'Host declined the authored takeoff');
  await page.click('#start-button');
  await page.evaluate(()=>document.activeElement.blur());
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().runTime>0);
  if(theme===2)await key('s','down');
  else if(theme<2)await key('Space');
  const start=performance.now();
  let last='',boost=false,release=false,climbing=true,leg=0,correction=0,mark=0,capture=0;
  while(performance.now()-start<400000){
    const r=await now();
    const dist=theme===1?obs.entry.x-r.x:obs.entry.z-r.z;
    obs.rows.push({...r,dist,wall:(performance.now()-start)/1000});
    if(r.phase!==last||dist>=mark){
      console.log(r.t.toFixed(2),r.phase,[r.x,r.y,r.z,r.v,dist].map(Math.round),r.impacts);
      last=r.phase;mark=Math.max(mark,Math.floor(dist/500)*500+500);
      save();
    }
    if(r.mode!=='running'||r.impacts||r.t>164)break;
    if(theme>=3){
      if(dist>=goal)break;
    }else if(theme===2){
      if(climbing&&r.pitch>1.43){await key('s','up');climbing=false}
      if(r.t>capture){await shot('shaft-'+capture);capture+=2}
      if(caseId==='vault'){
        if(r.y-obs.entry.y>420||r.t>15)break;
      }else{
        // Return through the second sinkhole, two cells upstream.
        const remaining=522.5-dist;
        if(!leg&&r.y-obs.entry.y>385){await key('w','down');leg=1}
        if(leg===1&&r.pitch<.14){await key('w','up');leg=2}
        if(leg===2&&remaining<72){await key('w','down');leg=3}
        if(leg===3&&r.pitch<-1.44){await key('w','up');leg=4}
        if(leg===4&&r.y<obs.entry.y+78){await key('s','down');leg=5}
        if(leg===5&&r.pitch>-.135){await key('s','up');leg=6}
        if(leg===6||r.t>33)break;
      }
    }else{
      // Fly by sight along the bed. Taps correct lateral drift without
      // overriding the game's integration or the recipient's collision test.
      if(!release&&r.t>=correction&&r.phase==='GLIDING'){
        const delta=theme===1?obs.entry.z-r.z:r.x-obs.entry.x;
        const drift=theme===1?-r.velocity.z:r.velocity.x;
        const error=drift+delta*.7;
        if(Math.abs(error)>1.7){
          const k=error>0?'q':'e';
          const delay=Math.min(70,Math.sqrt(Math.abs(error))*18);
          if(process.env.TAP){
            // Do not make a CDP snapshot round trip with the key held down.
            obs.keys.push({time:r.t,phase:r.phase,k,action:'press',delay});
            await page.keyboard.press(k,{delay});
          }else{
            await key(k,'down');await page.waitForTimeout(delay);await key(k,'up');
          }
          correction=r.t+.55;
        }
      }
      if(!boost&&r.t>2){await key('Shift','down');boost=true}
      if(r.t>1&&dist>=capture){await shot('valley-'+capture);capture+=2500}
      if(!release&&dist>goal-240&&r.phase==='GLIDING'){
        await key('Space');release=true;
      }
      if(dist>=goal)break;
    }
    await page.waitForTimeout(theme===2?24:100);
  }
  if(boost)await key('Shift','up');
  const end=obs.rows.at(-1);
  console.log('End',end.t,end.phase,end.dist,end.impacts);
  await shot('end');save();
  await page.keyboard.press('u');
  const download=page.waitForEvent('download');await page.click('#local-world-diagnostic');
  const filename=path.join(output,'flight.json');
  await (await download).saveAs(filename);
  const d=JSON.parse(fs.readFileSync(filename));
  assert.equal(d.motionEngine,'jielliuq/0.6.0');
  assert.equal(d.build.sourceCommit,pin.host.sourceCommit);
  obs.result=readDiagnostic(d,digest,fs.statSync(file).size);
  console.log('Report',obs.result.longestContinuousMeters,obs.result.impacts);save();
  await page.goto(producer.url+'/?world='+themes[theme]+'&seed='+seed+'&lang=zh');
  await page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending);
  if(theme>=3){
    await page.evaluate(()=>v2w.pose('flight'));
    await page.waitForFunction(()=>v2w.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending);
  }
  if(caseId==='return'){
    await page.evaluate(()=>v2w.pose('flight',{mode:'flight',position:[110,135,-110],target:[110,135,-170],cut:135}));
    await page.waitForFunction(()=>v2w.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending);
  }
  await page.click('#actions');await page.click('#exchange');
  if(theme<2)await page.check('#use-transect');
  await page.setInputFiles('#stream-report',filename);
  await page.waitForFunction(()=>document.querySelector('#stream-result').textContent||document.querySelector('#notice').textContent);
  obs.readback=await page.innerText('#stream-result');
  if(!obs.readback)console.log(await page.innerText('#notice'));
  await shot('readback');
  assert.ok(obs.readback.includes('player-observation'));
  assert.deepEqual(obs.errors,[]);
  assert.equal(end.impacts,0);
  if(caseId==='return'){
    assert.ok(leg===6&&end.y<obs.entry.y+25&&end.dist>520);
    assert.ok(Math.max(...obs.rows.map(r=>r.y))>obs.entry.y+380);
   }else if(theme>=3){
    assert.ok(end.dist>=goal&&end.dist<=390&&end.phase==='FLIGHT');
  }else if(theme===2)assert.ok(end.y-obs.entry.y>400);
  else {
    assert.ok(end.dist>=goal);
    assert.ok(obs.result.longestContinuousMeters>Math.min(1000,goal*.5));
    assert.ok(release&&obs.rows.some(r=>r.phase==='DETACHING')&&end.phase==='FLIGHT');
  }
  obs.pass=true;
} catch(e){
  obs.pass=false;obs.errors.push(e.message);await shot('failure').catch(()=>{});throw e;
} finally{
  save();if(video)recording=page.video();
  await context.close();
  try{if(recording)await recording.saveAs(path.join(output,'run.webm'))}
  finally{await browser.close();host.close();producer.close()}
}
