import fs from 'node:fs';
import assert from 'node:assert/strict';
import {serve} from '../src/server.js';
import {chromium} from 'playwright';

const [dir,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const site=await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
try{
  for(const key of ['falls','quays']){
    const view={width:1280,height:800};
    const ctx=await browser.newContext({locale:'zh-CN',viewport:view,recordVideo:{dir:out,size:{width:960,height:600}}});
    const page=await ctx.newPage(),video=page.video(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const file='examples/spatial/'+key+'/project.json',data=JSON.parse(fs.readFileSync(file));
    const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&!v2w.stats.lastFailure);
    await page.goto(site.url);await ready();
    await page.click('#browse');await page.click('#import');
    await page.setInputFiles('#menu input[type=file]',file);
    await page.waitForFunction(name=>v2w.project.name===name,data.name);await ready();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
    await page.screenshot({path:out+'/'+key+'.jpg',quality:93});
    await page.evaluate(()=>v2w.pose('flight',{mode:'flight',position:[110,260,455],target:[110,175,-100],cut:260}));
    await ready();
    const snap=()=>page.evaluate(()=>({time:performance.now(),position:v2w.view().position,hits:v2w.stats.hits,
      stalls:v2w.stats.stalls,frames:v2w.stats.frames,loaded:v2w.stats.loaded,unloaded:v2w.stats.unloaded}));
    const samples=[await snap()];
    await page.keyboard.down('w');
    for(let i=0;i<32;i++){
      await page.waitForTimeout(200);
      samples.push(await snap());
    }
    await page.keyboard.up('w');await ready();
    await page.screenshot({path:out+'/'+key+'-flight.jpg',quality:93});
    await ctx.close();
    fs.renameSync(await video.path(),out+'/'+key+'.webm');
    const end=samples.at(-1);
    fs.writeFileSync(out+'/'+key+'.json',JSON.stringify({name:data.name,errors,samples},null,2));
    assert.deepEqual(errors,[]);
    assert(end.hits===samples[0].hits&&samples[0].position[2]-end.position[2]>150);
  }
}finally{await browser.close();site.close()}
