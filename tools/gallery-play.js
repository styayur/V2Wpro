import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {serve} from '../src/server.js';
const [dir,out,locale='zh-CN']=process.argv.slice(2);
fs.mkdirSync(out);
const server=dir.startsWith('https://')?{url:dir,close(){}}:await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
const context=await browser.newContext({locale,viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:960,height:600}}});
const page=await context.newPage(),video=page.video(),errors=[],report={locale,errors};
page.on('pageerror',e=>errors.push(e.message));
const click=id=>page.locator('#'+id).click({timeout:10000});
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending&&v2w.stats.near===9&&!v2w.stats.lastFailure);
const shot=id=>page.screenshot({path:out+'/'+id+'.jpg',quality:90});
const menu=async()=>{await click('actions');await click('genesis')};
const leg=async check=>{
  await ready();
  const start=await page.evaluate(()=>({hits:v2w.stats.hits,x:v2w.view().position[0]}));
  await page.keyboard.down('w');
  try{await page.waitForFunction(({start,check})=>check?v2w.stats.hits>start.hits:v2w.view().position[0]<-465,{start,check},{timeout:5000})}
  finally{await page.keyboard.up('w')}
  return page.evaluate(start=>({x:v2w.view().position[0],hits:v2w.stats.hits-start.hits}),start);
};
try{
  await page.goto(server.url);await ready();await click('browse');await click('import');
  await page.setInputFiles('#menu input[type=file]','examples/fusion/basin/project.json');
  await page.waitForFunction(()=>v2w.project.name.includes('Confluence'));await ready();
  const rules=()=>page.evaluate(()=>v2w.project.rules);
  const original=await rules();
  await menu();await click('gallery-review');await shot('choose');await click('gallery-s1_spur-0');
  report.before=await leg(true);await menu();await click('gallery-review');await shot('preview');
  const download=page.waitForEvent('download',{timeout:12000});
  await click('gallery-export');await (await download).saveAs(out+'/transaction.json');
  await click('gallery-apply');report.after=await leg(false);await shot('reflight');
  assert(report.before.hits&&!report.after.hits);
  const changed=await rules();assert.notDeepEqual(changed,original);
  await menu();await click('gallery-review');await shot('clear');
  await click('gallery-look');await page.waitForTimeout(400);await shot('entrance');await menu();await click('undo');await ready();assert.deepEqual(await rules(),original);
  await click('redo');await ready();assert.deepEqual(await rules(),changed);
  report.history=true;
  await click('edit-semantic');
  await page.locator('#semantic-lines').uncheck();await shot('plan');
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(600);await shot('portrait');
  await page.setViewportSize({width:844,height:390});await page.waitForTimeout(600);await shot('landscape');
  assert.deepEqual(errors,[]);report.pass=true;
}catch(e){errors.push(e.message);await shot('failure');throw e}
finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  await context.close();await video.saveAs(out+'/review.webm');await video.delete();
  await browser.close();server.close();
}
