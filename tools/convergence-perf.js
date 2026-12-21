// Run the three stamped sites in both orders on the same browser.
// P95 is the observed frame interval, including refresh and CPU work.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {createHash} from 'node:crypto';
const [out,...roots]=process.argv.slice(2);
assert(roots.length===3&&!fs.existsSync(out));
const rows=[],errors=[];
const save=()=>fs.writeFileSync(out,JSON.stringify({rows,errors},null,2));
const versions=roots.map(root=>{
  const manifest=JSON.parse(fs.readFileSync(root+'/build-manifest.json'));
  for(const name of ['app.js','terrain-worker.js'])
    assert.equal(createHash('sha256').update(fs.readFileSync(root+'/'+name)).digest('hex'),manifest.files[name]);
  return {root,revision:manifest.commit,version:manifest.version};
});
const project=JSON.parse(fs.readFileSync('examples/fusion/basin/project.json'));
for(const software of [false,true]){
  const browser=await chromium.launch({channel:'chromium',args:['--enable-precise-memory-info','--ignore-gpu-blocklist',
    ...(software?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--use-angle=d3d11'])]});
  try{
    for(const repeat of [false,true])for(const {root,revision,version} of (repeat?[...versions].reverse():versions)){
      const server=await serve(root);
      const page=await browser.newPage();
      const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&!v2w.stats.lastFailure,null,{timeout:60000});
      page.on('pageerror',e=>errors.push(e.message));
      try{
        await page.goto(server.url);await ready();
        await page.evaluate(p=>v2w.change(p,true),project);await ready();
        const gpu=await page.evaluate(()=>{
          const gl=document.querySelector('canvas').getContext('webgl2');
          return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
        });
        assert.equal(/swiftshader/i.test(gpu),software);
        for(const width of software?[640,960]:[960,1440]){
          await page.setViewportSize({width,height:Math.round(width*.625)});
          for(const quality of repeat?['economy','full']:['full','economy']){
            await page.evaluate(quality=>{
              v2w.changeQuality(quality);
              v2w.pose('flight',{mode:'flight',position:[110,420,265],target:[155,390,70],cut:240});
            },quality);
            await ready();await page.waitForTimeout(500);
            await page.keyboard.down('w');await page.waitForTimeout(600);
            const begin=await page.evaluate(()=>{
              v2w.stats.dt.length=0;return {t:performance.now(),frames:v2w.stats.frames,position:v2w.view().position};
            });
            await page.waitForTimeout(software?5500:3500);
            await page.keyboard.up('w');await ready();
            const metrics=await page.evaluate(begin=>{
              const {dt,frames,peakBytes,bytes,scale,loaded,unloaded,hits,stalls,workerRestarts}=v2w.stats;
              const sorted=dt.slice(1).sort((a,b)=>a-b),q=f=>sorted[Math.floor(sorted.length*f)];
              const canvas=document.querySelector('canvas');
              return {p50:q(.5),p95:q(.95),n:sorted.length,elapsedMs:performance.now()-begin.t,frames:frames-begin.frames,
                pixels:canvas.width*canvas.height,scale,peakBytes,bytes,heap:performance.memory.usedJSHeapSize,resident:loaded-unloaded,
                hits,stalls,workerRestarts,metres:Math.hypot(...v2w.view().position.map((v,i)=>v-begin.position[i]))};
            },begin);
            assert(metrics.n>0&&metrics.metres>0&&metrics.resident===81&&!metrics.hits);
            const t=performance.now();
            await page.evaluate(()=>v2w.change({...v2w.project,seed:v2w.project.seed+1}));
            await ready();metrics.seedRebuildMs=performance.now()-t;
            await page.evaluate(()=>v2w.change({...v2w.project,seed:v2w.project.seed-1}));
            await ready();assert.deepEqual(errors,[]);
            rows.push({version,revision,gpu,repeat,width,quality,...metrics});save();
            console.log(rows.length,version,software,width,quality,metrics.n,metrics.p95);
          }
        }
      }finally{save();await page.close();server.close()}
    }
  }finally{await browser.close()}
}
