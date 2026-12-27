import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';

const [dir,out]=process.argv.slice(2);
const site=await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-precise-memory-info']});
const page=await browser.newPage({viewport:{width:1366,height:818}});
const errors=[],rows=[];
page.on('pageerror',e=>errors.push(e.message));
const click=id=>page.locator('#'+id).click();
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending&&v2w.stats.near===9&&!v2w.stats.lastFailure);
const digest=()=>page.evaluate(()=>v2w.fingerprints());
try{
  await page.goto(site.url);await ready();
  await click('browse');await click('import');
  await page.setInputFiles('#menu input[type=file]','examples/fusion/basin/project.json');
  await page.waitForFunction(()=>v2w.project.name.includes('Confluence'));await ready();
  const cdp=await page.context().newCDPSession(page);
  await click('actions');await click('genesis');
  const base=await digest();
  for(let i=0;i<12;i++){
    await click('edit-semantic');
    await page.selectOption('#semantic-object','n7');
    await page.fill('#semantic-w',i%2?'31':'52');await page.locator('#semantic-w').blur();
    await page.evaluate(()=>{
      performance.clearMeasures();
      document.getElementById('semantic-compile').addEventListener('click',()=>{
        const start=performance.now(),worker=v2w.stats.worker.totalMs;
        window.editResult=new Promise((resolve,reject)=>{
          let drained;
          const tick=()=>{
            if(performance.now()-start>30000)return reject(Error('Edit deadline'));
            const dispatch=performance.getEntriesByName('v2w.edit-dispatched').at(-1);
            if(dispatch&&!v2w.stats.pending&&!v2w.stats.lastFailure&&document.querySelector('#save-genesis')){
              if(drained){
                const end=performance.now();
                return resolve({totalMs:end-start,solveCompileMs:performance.getEntriesByName('v2w.solve-and-compile').at(-1).duration,
                  verifyMs:performance.getEntriesByName('v2w.mesh-verification').at(-1).duration,
                  workerCpuSumMs:v2w.stats.worker.totalMs-worker,dispatchToIdleMs:drained-dispatch.startTime-dispatch.duration,
                  idleToFrameMs:end-drained,heap:performance.memory.usedJSHeapSize,peakBytes:v2w.stats.peakBytes,
                  resident:v2w.stats.loaded-v2w.stats.unloaded,restarts:v2w.stats.workerRestarts,local:v2w.stats.rebuild.local});
              }
              drained=performance.now();
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      },{once:true,capture:true});
    });
    await click('semantic-compile');
    const row=await page.evaluate(()=>window.editResult);
    assert(row.local&&row.resident===81);
    const local=await digest();
    if(i%2)assert.deepEqual(local,base);else assert.notDeepEqual(local,base);
    // A forced seed round trip bypasses incremental reuse on both legs.
    await page.evaluate(()=>{window.restore=structuredClone(v2w.project);v2w.change({...restore,seed:restore.seed+1})});
    await ready();await page.evaluate(()=>v2w.change(restore));await ready();
    assert.deepEqual(await digest(),local);
    await cdp.send('HeapProfiler.collectGarbage');
    row.postGc=(await cdp.send('Runtime.getHeapUsage')).usedSize;
    rows.push(row);
    fs.writeFileSync(out,JSON.stringify({browser:browser.version(),rows,errors},null,2));
    console.log(i,row.totalMs);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();site.close()}
