import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {themes} from '../stream/index.js';
import fs from 'node:fs';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
const site=await serve('dist');
const page=await browser.newPage({viewport:{width:1280,height:800},locale:'zh-CN'});
page.on('pageerror',e=>console.error(e.message));
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,480))});
fs.mkdirSync('web/thumbs',{recursive:true});
fs.mkdirSync('.v2w',{recursive:true});
await page.addInitScript(()=>localStorage.setItem('v2w.intro','1'));
try{
for(const theme of [...themes,...(process.argv.includes('--stream')?[]:Object.keys(JSON.parse(fs.readFileSync('dist/worlds.json'))))]){
  console.log(theme);
  await page.goto(site.url+'/?world='+theme);
  await page.waitForFunction(()=>window.v2w?.stats.frames>2&&!window.v2w.stats.pending,null,{timeout:30000});
  await page.waitForTimeout(200);
  if(themes.includes(theme)){
    console.log(await page.evaluate(()=>({...v2w.stats,dt:undefined})));
    await page.screenshot({path:'.v2w/'+theme+'.jpg'});
  }
  const shot=await page.evaluate(()=>{
    v2w.snapshot();
    const c=document.createElement('canvas');c.width=300;c.height=180;
    c.getContext('2d').drawImage(document.querySelector('canvas'),0,0,300,180);
    return c.toDataURL('image/jpeg',.9);
  });
  fs.writeFileSync('web/thumbs/'+theme+'.jpg',Buffer.from(shot.split(',')[1],'base64'));
}
}finally{await browser.close();site.close()}
