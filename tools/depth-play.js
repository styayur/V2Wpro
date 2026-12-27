import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';

const [site,input,out]=process.argv.slice(2);
const host=await serve(site);
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1366,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(90000);
  const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending&&v2w.stats.near===9);
  await page.goto(host.url);await ready();
  await page.click('#browse');await page.click('#references');
  await page.setInputFiles('#menu input[type=file]',input);
  await page.click('#semantic-analyze');
  await page.waitForFunction(()=>!document.querySelector('#semantic-analyze')?.disabled);
  if(!await page.locator('#semantic-plan').count())throw Error(await page.locator('#menu').innerText());
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#semantic-export')]);
  const doc=JSON.parse(fs.readFileSync(await download.path()));
  const m=doc.measurements.find(m=>m.kind==='point-map');
  assert.ok(m&&m.metric==='UNKNOWN'&&m.valid>0);
  assert.ok(doc.objects.length>0&&doc.objects.every(o=>o.origin==='inferred'));
  await page.click('#semantic-compile');
  await page.waitForFunction(()=>v2w.project.sources.some(s=>s.kind==='semantic'));await ready();
  const stats=await page.evaluate(()=>({tiles:v2w.stats.tiles,restarts:v2w.stats.workerRestarts,failure:v2w.stats.lastFailure}));
  assert.ok(!stats.failure);
  const report={browser:browser.version(),objects:doc.objects.length,metric:m.metric,valid:m.valid,backend:m.backend,stats,errors};
  const extra=doc.measurements.filter(x=>x.kind==='depth-reprojection');
  if(extra.length)report.additionalViews=extra.map(v=>({status:v.status,links:v.links.length}));
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.log(report);
  assert.deepEqual(errors,[]);
}finally{await browser.close();host.close()}
