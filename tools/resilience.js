import {chromium} from 'playwright';
import pkg from '../package.json' with {type:'json'};
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {serve} from '../src/server.js';
const [dir='dist',out='playtest/recovery']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const results={errors:[],checks:[]};
const site=await serve(dir);
const browser=await chromium.launch(process.env.D3D?{channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-webgl']}:{args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:920,height:580}});
page.on('pageerror',e=>results.errors.push(e.message));
page.setDefaultTimeout(30000);
const shot=label=>page.screenshot({path:path.join(out,label+'.jpg'),quality:91});
const check=(name,detail)=>{console.log(name,detail);results.checks.push({name,detail})};
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending);
const esc=()=>page.keyboard.press('Escape');
const hash=()=>page.evaluate(async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v2w.glb())))
  .map(x=>x.toString(16).padStart(2,'0')).join(''));
try{
  let offline=true;
  const urls=new Set();
  page.on('request',r=>urls.add(r.url()));
  await page.route(url=>url.pathname.endsWith('/terrain-worker.js'),r=>offline?r.abort('failed'):r.continue());
  await page.goto(site.url+'/?world=luminous-subterra&seed=16838&lang=en');
  await page.waitForFunction(()=>window.v2w?.stats.lastFailure==='worker');
  assert.equal(await page.evaluate(()=>v2w.stats.workerRestarts),2);
  for(const file of ['app.js','style.css','terrain-worker.js']){
    assert(urls.has(new URL(file+'?v='+pkg.version,site.url).href),file);
  }
  check('app, CSS and worker share the release cache key',pkg.version);
  await page.click('#actions');await page.click('#inspector');
  await shot('interrupted');
  offline=false;await page.click('#retry-terrain');await ready();await esc();await esc();
  check('blocked workers and explicit retry',await page.evaluate(()=>v2w.stats.tiles));
  const expected=await hash();
  await page.evaluate(()=>v2w.pose('lower'));await ready();
  const before=await page.evaluate(()=>v2w.view());
  await shot('before');
  await page.evaluate(()=>{
    const canvas=document.querySelector('canvas');
    window.loss=canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    if(!loss)throw Error('Missing WEBGL_lose_context');
    loss.loseContext();
  });
  await page.waitForFunction(()=>document.querySelector('canvas').getContext('webgl2').isContextLost());
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(()=>{try{v2w.snapshot();return false}catch{return true}}),true);
  await page.evaluate(()=>loss.restoreContext());
  await page.waitForFunction(()=>v2w.stats.contextRestores===1);
  await ready();await page.waitForTimeout(360);
  assert.deepEqual(await page.evaluate(()=>v2w.view()),before);
  assert.equal(expected,await hash());
  const size=await page.evaluate(()=>v2w.snapshot().length);
  assert.ok(size>20000);await shot('restored');
  check('restored same pose and exact GLB',{expected,size});
  await page.evaluate(()=>v2w.pose('section'));await ready();
  await page.waitForTimeout(500);
  const frame=await page.evaluate(()=>v2w.stats.frames);
  await page.waitForTimeout(1250);
  assert.equal(await page.evaluate(()=>v2w.stats.frames),frame);
  check('1.25 s stationary draws',0);
  await page.keyboard.press('e');await page.click('#views');
  for(const [q,k] of [['economy',.65],['full',1]]){
    await page.selectOption('#quality',q);
    assert.equal(await page.evaluate(()=>v2w.stats.scale),k);
  }
  for(const [width,height] of [[375,641],[740,360],[1110,720]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(220);
    const r=await page.locator('#menu').boundingBox();
    assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1,JSON.stringify(r));
    assert.ok(await page.evaluate(()=>document.querySelector('canvas').width===innerWidth));
  }
  await esc();assert.equal(await page.evaluate(()=>document.activeElement.id),'views');
  await esc();check('quality, resize and focus return',true);
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('quota','QuotaExceededError')}});
  await page.keyboard.press('b');await page.click('#new-world');
  await page.locator('#menu input[type=number]').fill('3366');await page.click('#generate');
  await page.waitForFunction(()=>v2w.project.seed===3366);
  assert.match(await page.innerText('#notice'),/Temporary/);
  await ready();await page.click('#actions');await page.click('#exchange');
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
  assert.equal(JSON.parse(fs.readFileSync(await download.path())).seed,3366);
  check('blocked storage and file export',true);
  await esc();await esc();
  await page.keyboard.press('b');await page.click('#import');
  await page.locator('#menu input[type=file]').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"format":"v2w-project/99"}')});
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Invalid project'));
  assert.equal(await page.evaluate(()=>v2w.project.seed),3366);
  check('invalid import leaves current world intact',true);
  assert.deepEqual(results.errors,[]);
  results.pass=true;
} catch(e){results.errors.push(e.message);await shot('failure');throw e}
finally{
  fs.writeFileSync(path.join(out,'recovery.json'),JSON.stringify(results,null,2));
  await browser.close();site.close();
}
