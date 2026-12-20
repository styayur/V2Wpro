// CPU microbenchmark, deliberately separate from requestAnimationFrame statistics.
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {serve} from '../src/server.js';
import {themes} from '../stream/index.js';
const [base,dist,out]=process.argv.slice(2);
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']});
const result={browser:browser.version(),batch:500,samples:[]};
try{
  for(const [version,folder] of [['baseline',base],['candidate',dist]]){
    const site=await serve(folder);
    try{
      const page=await browser.newPage({viewport:{width:960,height:600}});
      for(const theme of themes.slice(0,3)){
        await page.goto(site.url+'/?world='+theme+'&seed=16838');
        await page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending);
        const values=await page.evaluate(n=>{
          v2w.pose('flight');
          const margin=v2w.clearance,position=v2w.view().position;
          let checksum=0;
          const samples=[];
          for(let i=0;i<25;i++){
            const t=performance.now();
            for(let j=0;j<n;j++)checksum+=v2w.clearance;
            if(i>=5)samples.push(performance.now()-t);
          }
          return {margin,position,checksum,samples};
        },result.batch);
        const prior=result.samples.find(e=>e.theme===theme);
        if(prior){
          assert.deepEqual(prior.position,values.position);
          assert.equal(prior.checksum,values.checksum);
        }
        result.samples.push({version,theme,...values});
        console.log(theme,version,values.margin,values.samples.toSorted((a,b)=>a-b)[10]);
      }
      await page.close();
    }finally{site.close()}
  }
  fs.writeFileSync(out,JSON.stringify(result,null,2));
}finally{await browser.close()}
