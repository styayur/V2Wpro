import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {readProject} from '../src/project.js';
import {themes} from '../stream/index.js';
const [source='dist',out='evidence/cosmogenesis']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const site=/^https?:/.test(source)?{url:source,close(){}}:await serve(source);
const browser=await chromium.launch(process.env.D3D?{channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']}:{args:['--enable-unsafe-swiftshader']});
const cases=[],errors=[];
const online=site.url.startsWith('https:');
const url=site.url.replace(/\/$/,'')+'/';
async function check(locale,mobile){
  const ctx=await browser.newContext({locale,viewport:mobile?{width:390,height:844}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile});
  const page=await ctx.newPage();
  const name=(mobile?'mobile-':'desktop-')+locale.slice(0,2);
  const shot=key=>page.screenshot({path:path.join(out,key+'.jpg'),quality:91});
  const click=async s=>mobile?page.tap(s):page.click(s);
  const key=k=>page.keyboard.press(k);
  const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending);
  const menu=async()=>{await click('#actions');await page.waitForSelector('#menu.context')};
  const library=async()=>{await click('#browse');await page.waitForSelector('#menu.library')};
  const shut=async()=>{while(await page.isVisible('#menu'))await key('Escape')};
  const layout=async()=>assert.ok(await page.evaluate(()=>{
    const r=document.querySelector('#menu').getBoundingClientRect();
    return document.documentElement.scrollWidth<=innerWidth&&r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
  }));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))});
  page.on('request',r=>{if(r.url().startsWith('http')&&new URL(r.url()).origin!==new URL(url).origin)errors.push(r.url())});
  page.setDefaultTimeout(online?75000:20000);
  try{
    console.log(name);
    await page.goto(url);await ready();await page.waitForTimeout(240);
    assert.equal(await page.getAttribute('html','lang'),locale==='zh-CN'?'zh-CN':'en');
    await shot(name);await layout();
    if(!mobile){
      await page.mouse.click(620,544);
      await page.waitForSelector('#menu.context');
      assert.ok(await page.evaluate(()=>v2w.selected?.id&&Number.isInteger(v2w.selected.face)));
      await key('i');await page.waitForSelector('#menu.manual');
      await key('Escape');await page.waitForSelector('#menu.context');
      await key('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'world-view');
      await key('b');
    }else await library();
    await page.waitForSelector('.slot img');
    await page.waitForFunction(()=>[...document.images].every(m=>m.complete&&m.naturalWidth>0));
    await layout();await shot(name+'-library');
    await click('.slot:nth-child(3) button');await ready();
    assert.equal(await page.evaluate(()=>v2w.project.theme),themes[2]);
    await menu();await click('#views');await click('#view-section');await page.fill('#cut','175');
    await layout();await shot(name+'-section');await shut();
    await menu();await click('#views');await click('#view-surface');await ready();
    await page.waitForFunction(()=>v2w.stats.mode==='surface');
    await menu();await click('#views');await click('#view-lower');await ready();
    await page.waitForFunction(()=>v2w.stats.mode==='lower');
    if(mobile){
      const first=await page.evaluate(()=>v2w.stats.position);
      const pad=await page.locator('#pilot button').first().boundingBox();
      const cdp=await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pad.x+8,y:pad.y+9}]});
      await page.waitForFunction(p=>v2w.stats.position.some((n,i)=>Math.abs(n-p[i])>1),first);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    await click('#info');await layout();await shot(name+'-manual');await key('Escape');
    await menu();await click('#genesis');await layout();
    const loads=await page.evaluate(()=>v2w.stats.loaded);
    await page.fill('#gen-sunlight','1.28');
    await page.waitForFunction(()=>v2w.project.rules.sunlight===1.28);
    assert.equal(loads,await page.evaluate(()=>v2w.stats.loaded));
    await page.fill('#gen-forest','0.11');await ready();
    await page.waitForFunction(()=>v2w.project.rules.forest===.11);
    await click('#undo');await page.waitForFunction(()=>v2w.project.rules.forest===.72);
    await click('#redo');await click('#compare');await page.waitForFunction(()=>v2w.project.rules.forest===.72);
    await click('#compare');await page.waitForFunction(()=>v2w.project.rules.forest===.11);
    await click('#defaults');await page.fill('#gen-seed','0');await key('i');assert.ok(await page.isVisible('#regenerate'));
    await page.fill('#gen-seed','0');await click('#regenerate');await ready();
    await page.waitForFunction(()=>v2w.project.seed===0);
    await shot(name+'-genesis');await click('#save-genesis');await shut();
    const view=await page.evaluate(()=>v2w.view());
    await page.reload();await ready();
    assert.equal(await page.evaluate(()=>v2w.project.seed),0);
    assert.equal(view.mode,await page.evaluate(()=>v2w.view().mode));
    await library();await click('#tab-1');await click('.slot button+button');
    await page.fill('#menu input','i · B · E');await click('#rename');
    await click('.slot button+button');await click('#favorite');await click('#tab-2');
    assert.equal(await page.innerText('.slot strong'),'i · B · E');
    await click('.slot button+button');await click('#duplicate');
    assert.equal(await page.locator('.slot').count(),2);
    await click('.slot:first-child button+button');await click('#delete');
    await click('.slot button');await click('#restore');
    await click('.slot:first-child button+button');await click('#delete');
    await click('.slot button');await click('#purge');await click('#confirm-purge');
    assert.equal(await page.locator('.slot').count(),0);await shut();
    await menu();await click('#exchange');
    const pending=page.waitForEvent('download');await click('#export');
    const file=await pending,buffer=fs.readFileSync(await file.path());
    const project=readProject(JSON.parse(buffer));assert.equal(project.seed,0);
    await shut();await library();await click('#import');
    await page.setInputFiles('#menu input[type=file]',{name:'project.json',mimeType:'application/json',buffer});await ready();
    await page.waitForSelector('#menu',{state:'hidden'});
    await menu();await click('#inspector');await click('#layer-collision');await click('#layer-routes');
    await layout();await shot(name+'-inspector');await shut();
    if(!mobile&&locale==='en-US'){
      await library();await click('#references');
      await page.fill('#brief','forest valley');
      await page.setInputFiles('#menu input[type=file]',['examples/reference.mp4','web/thumbs/canopy.jpg','web/thumbs/gate.jpg','examples/district.glb']);
      await click('#analyze-source');await click('#from-source');await ready();
      const made=await page.evaluate(()=>v2w.project);
      assert.equal(made.rules.forest,1);assert.equal(made.rules.valley,1.4);
      assert.equal(made.sources[0].frames.length,3);
      fs.writeFileSync(path.join(out,'reference-project.json'),JSON.stringify(made,null,2));
      await shot('reference-world');
      await library();await click('#import');
      await page.setInputFiles('#menu input[type=file]','examples/canopy.json');
      await page.waitForFunction(()=>window.v2w?.version==='2.0');
      await page.goto(url+'?world=topogenesis&seed=8131');await page.waitForFunction(()=>window.v2w?.stats.frames>4);
      await menu();await click('#research');await click('#layer-proxy');
      await page.selectOption('#motion-edge',{index:2});await page.fill('#motion-station','465');
      assert.match(await page.innerText('#station-values'),/m\/s/);
      await shot('motion');await click('#info');await page.waitForSelector('#menu.manual');
      await shut();await page.waitForTimeout(150);
    }
    cases.push(name);
  }catch(e){await shot('failure');console.error(await page.locator('#notice').innerText(),errors);throw e}
  finally{await ctx.close()}
}
try{
  for(const locale of ['en-US','zh-CN'])for(const mobile of [false,true])await check(locale,mobile);
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify({browser:browser.version(),source:online?url:'local',cases,errors},null,2));
}finally{await browser.close();site.close()}
