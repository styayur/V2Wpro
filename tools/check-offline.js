import {chromium} from 'playwright';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import pkg from '../package.json' with {type:'json'};
import {createHash} from 'node:crypto';
const dir=process.argv[2];
const manifest=JSON.parse(fs.readFileSync(join(dir,'build-manifest.json')));
assert.equal(manifest.version,pkg.version);
if(process.argv[3])assert.equal(manifest.commit,process.argv[3]);
for(const [file,sha] of Object.entries(manifest.files)){
  assert.equal(createHash('sha256').update(fs.readFileSync(join(dir,file))).digest('hex'),sha,file);
}
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:820,height:520},offline:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
const url=pathToFileURL(join(dir,'Open.html')).href;
try{
 for(const id of ['','silk-expanse','luminous-subterra','snowmelt','estuary','arcade','canopy','topogenesis']){
   await page.goto(url+(id?'?world='+id:''));
   await page.waitForFunction(()=>window.v2w?.stats.frames>=3&&!v2w.stats.pending);
   if(!id){
     await page.keyboard.press('b');await page.click('#save-current');
     await page.waitForSelector('.slot strong');
     await page.reload();
     await page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending);
     await page.keyboard.press('b');await page.click('#tab-3');
     await page.click('.slot button');
     await page.waitForFunction(()=>window.v2w?.version==='2.0');
     await page.keyboard.press('b');await page.click('#tab-0');await page.click('.slot button');
     await page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending);
   }
   console.log(id||'default',await page.evaluate(()=>[window.v2w.stats.triangles,window.v2w?.project?.generator??window.v2w.version]));
 }
 assert.deepEqual(errors,[]);
 console.log(manifest.version,manifest.commit,Object.keys(manifest.files).length,'files match');
}finally{console.log(errors);await browser.close()}
