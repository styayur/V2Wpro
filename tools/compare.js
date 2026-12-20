import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import fs from 'node:fs';
const [baseline,subject='dist',out='evidence/cosmogenesis/performance.json']=process.argv.slice(2);
if(!baseline)throw Error('Pass a built baseline checkout followed by the candidate directory');
const browser=await chromium.launch(process.env.D3D?{channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist','--enable-precise-memory-info']}:{args:['--enable-unsafe-swiftshader','--enable-precise-memory-info']});
const report={viewport:[1280,800],browser:browser.version(),samples:[]};
try{
 for(const [label,dir,query] of [['baseline',baseline,'?world=topogenesis'],['same study',subject,'?world=topogenesis'],['stream',subject,'']]){
  const site=await serve(dir);
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  try{
   await page.goto(site.url+'/'+query);
   await page.waitForFunction(()=>window.v2w?.stats.frames>=3&&!v2w.stats.pending);
   if(process.env.QUALITY&&label==='stream')await page.evaluate(q=>v2w.changeQuality(q),process.env.QUALITY);
   const metrics=await page.evaluate(async()=>{
     const canvas=document.querySelector('canvas');
     const gl=canvas.getContext('webgl2');
     const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
     const dt=[];let previous;
     const start=performance.now();
     for(let i=0;i<110;i++){
       v2w.redraw?.();
       const now=await new Promise(requestAnimationFrame);
       if(i>=20)dt.push(now-previous);
       previous=now;
     }
     const {drawCalls,triangles,geometries,bytes,tiles}=v2w.stats;
     dt.sort((a,b)=>a-b);
     return {gpu,canvas:[canvas.width,canvas.height],readyMs:start,heap:performance.memory.usedJSHeapSize,
       p50:dt[45],p95:dt[85],drawCalls,triangles,geometries,bytes,tiles};
   });
   console.log(label,metrics);
   report.samples.push({label,...metrics});
  }finally{await page.close();site.close()}
 }
 fs.writeFileSync(out,JSON.stringify(report,null,2));
}finally{await browser.close()}
