import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {readDiagnostic} from '../src/flight-diagnostic.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import path from 'node:path';
const host=await serve(process.argv[2]??'../Skimmer-Scraper/dist'),site=await serve('dist');
const stream=process.argv.includes('--stream');
const out=path.resolve('evidence/cosmogenesis'+(stream?'/stream':''));
const studyUrl=site.url+(stream?'/':'/?world=district');
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({locale:'zh-CN',viewport:{width:1024,height:678}});
page.setDefaultTimeout(90000);
page.on('pageerror',e=>console.error(e.message));
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))});
const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:88});
try{
  console.log('Export',studyUrl);
  await page.goto(studyUrl);
  await page.waitForFunction(()=>window.v2w?.stats.frames>3&&!v2w.stats.pending);
  const study=async()=>{
    await page.keyboard.press('e');
    if(stream){await page.locator('#exchange').click();return}
    await page.locator('#research').click();
    await page.locator('#exchange-panel summary').click();
  };
  await study();
  const waiting=page.waitForEvent('download');
  await page.locator(stream?'#export-glb':'#save-glb').click();
  const glb=await waiting;
  const bytes=fs.readFileSync(await glb.path());
  const sha=createHash('sha256').update(bytes).digest('hex');
  if(!stream)assert.equal(sha,'a707d463ce3279c9517d51b3dccde296c461eea2131b214315923b58b4f383d0');
  console.log('Import into Skimmer',sha);
  await page.goto(host.url+'/?seed=334458&gen=3');
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__?.snapshot().ready);
  await page.keyboard.press('u');
  const library=page.locator('#local-world-library');
  if(!await library.evaluate(e=>e.open))await library.locator(':scope > summary').click();
  await page.locator('#local-world-file').setInputFiles({name:stream?'isles.glb':'district.glb',mimeType:'model/gltf-binary',buffer:bytes});
  await page.locator('#local-world-analyze').click();
  await page.locator('#local-world-config').waitFor({state:'visible'});
  // Test the explicit -Z corridor between authored crest and exit. The game's
  // auto-spawn has its own separate observation including a reflection.
  if(!stream){
  await page.getByText('比例、方向与出生点',{exact:true}).click();
  await page.locator('#local-world-manual').check();
  for(const [axis,value] of Object.entries({x:0,y:132,z:22}))
    await page.locator('#local-world-config [name='+axis+']').fill(String(value));
  }
  await page.locator('#local-world-save').uncheck();
  await page.locator('#local-world-apply').click();
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().localWorld);
  console.log('Fly',await page.evaluate(()=>window.__SKIMMER_SCRAPER__.snapshot().localWorld.spawn));
  await page.locator('#start-button').click();
  await page.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().runTime>1.4);
  await shot('skimmer');
  await page.keyboard.press('u');
  const download=page.waitForEvent('download');
  await page.locator('#local-world-diagnostic').click();
  const report=await download;
  const file=out+'/flight.json';
  await report.saveAs(file);
  const diagnostic=JSON.parse(fs.readFileSync(file));
  assert.ok(diagnostic.trace.length>1);
  assert.equal(diagnostic.trace.at(-1).impacts,0);
  assert.ok(diagnostic.trace.at(-1).position.z<diagnostic.trace[0].position.z-70);
  const result=readDiagnostic(diagnostic,sha,bytes.length);
  console.log(result.outcome,diagnostic.trace.length);
  await page.goto(studyUrl);
  await page.waitForFunction(()=>window.v2w?.stats.frames>3&&!v2w.stats.pending);
  await study();
  await page.locator(stream?'#stream-report':'#flight-report').setInputFiles(file);
  const selector=stream?'#stream-result':'#report-result';
  await page.waitForFunction(s=>document.querySelector(s).textContent,selector);
  const text=await page.locator(selector).innerText();
  console.log('Read back',text);
  assert.ok(text.includes(result.outcome));
  await page.locator(selector).scrollIntoViewIfNeeded();
  await shot('readback');
}catch(err){await shot('roundtrip-error');throw err}
finally{await browser.close();host.close();site.close()}
