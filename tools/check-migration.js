import {serve} from '../src/server.js';
import fs from 'node:fs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const [base,dir,out,version='0.8.0']=process.argv.slice(2);
const old=await serve(base),next=await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({locale:'zh-CN'});
const errors=[],results=[];
page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending);
const hash=async()=>{
  await ready();
  const glb=await page.evaluate(async()=>{
    const bytes=v2w.glb();
    return {digest:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join(''),bytes:bytes.length};
  });
  return glb;
};
try{
  for(const [theme,seed] of [['celestial-archipelago',24757],['silk-expanse',507816],['luminous-subterra',16838],
    ...(version==='0.9.0'?[['snowmelt',66107],['estuary',8131]]:[])]){
    const q='/?world='+theme+'&seed='+seed;
    await page.goto(old.url+q);
    const original=await hash();
    await page.keyboard.press('e');await page.click('#exchange');
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
    const buffer=fs.readFileSync(await download.path());
    await page.goto(next.url+q);await ready();
    const current=await hash();
    assert.notEqual(current.digest,original.digest);
    await page.keyboard.press('b');await page.click('#import');
    await page.locator('#menu input[type=file]').setInputFiles({name:'archive.json',mimeType:'application/json',buffer});
    await page.waitForFunction(v=>v2w.project.generator.endsWith('@'+v),version);
    const migrated=await hash();
    assert.deepEqual(migrated,original);
    await page.reload();await ready();
    const reloaded=await hash();
    assert.deepEqual(reloaded,original);
    results.push({theme,seed,projectSha256:createHash('sha256').update(buffer).digest('hex'),original,current,migrated,reloaded});
    console.log(theme,seed,original.digest);
  }
  assert.deepEqual(errors,[]);
}finally{
  fs.writeFileSync(out,JSON.stringify({results,errors},null,2)+'\n');
  await browser.close();next.close();old.close();
}
