import {chromium} from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {serve} from '../src/server.js';
const browser=await chromium.launch(process.env.D3D?{channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist','--enable-precise-memory-info']}:{args:['--enable-unsafe-swiftshader','--enable-precise-memory-info']});
const site=await serve(process.argv[2]||'dist');
const seconds=Number(process.argv[3]??300);
const page=await browser.newPage({viewport:{width:960,height:600}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
const out=process.argv[4]??'evidence/cosmogenesis/endurance.json';
fs.mkdirSync(path.dirname(out),{recursive:true});
try {
  await page.goto(site.url);
  const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending&&v2w.stats.near===9,null,{timeout:60000});
  await ready();
  const begin=Date.now(),samples=[];
  for(let i=0;Date.now()-begin<seconds*1000||i<6;i++){
    await page.locator('#browse').click();
    await page.locator('.slot button').nth(i%3).click();
    await ready();
    await page.evaluate(i=>{
      // Traverse successive, previously unseen signed tiles above the canopy.
      // Include near-origin and rebased regions with the same input.
      const x=(i%2===0?-1:1)*i*1570+110;
      v2w.pose('flight',{mode:'flight',position:[x,654,170],target:[x,635,110],cut:200});
      v2w.stats.dt.length=0;
    },i);
    await ready();
    await page.keyboard.down('w');await page.keyboard.down('Space');
    await page.waitForTimeout(8000);
    await page.keyboard.up('w');await page.keyboard.up('Space');
    await ready();
    const sample=await page.evaluate(()=>{
      const {loaded,unloaded,geometries,bytes,peakBytes,dt,position,stalls,hits,tiles,near,frames}=v2w.stats;
      const sorted=dt.slice(1).sort((a,b)=>a-b);
      return {theme:v2w.project.theme,loaded,unloaded,geometries,bytes,peakBytes,position,stalls,hits,tiles,near,frames,
        p95Ms:sorted[Math.floor(sorted.length*.95)],heap:performance.memory.usedJSHeapSize};
    });
    sample.seconds=(Date.now()-begin)/1000;
    console.log(i,sample.theme,sample.loaded,sample.unloaded,sample.geometries,sample.heap,sample.seconds);
    assert.equal(sample.loaded-sample.unloaded,81);assert.equal(sample.near,9);
    assert.ok(sample.position[2]<-50);
    assert.ok(sample.geometries<=85&&sample.peakBytes<=48*1048576);
    samples.push(sample);
    fs.writeFileSync(out,JSON.stringify({browser:browser.version(),viewport:[960,600],samples,errors},null,2));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();site.close()}
