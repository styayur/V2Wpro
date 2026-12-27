import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const [root,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const site=root.startsWith('https://')?{url:root,close(){}}:await serve(root);
const browser=await chromium.launch({channel:'chromium',args:process.env.D3D?['--use-angle=d3d11','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']});
const errors=[],checks=[],result={source:root,device:'NOT_VERIFIED',browser:browser.version(),checks,errors};
try{
  for(const native of [false,true]){
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},locale:native?'zh-CN':'en-US'});
    page.setDefaultTimeout(7000);
    const cdp=await page.context().newCDPSession(page);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])});
    page.on('requestfailed',r=>errors.push([r.url(),r.failure()]));
    await page.addInitScript(enabled=>{
      window.fullscreenCalls=0;
      if(!enabled)Object.defineProperty(document,'fullscreenEnabled',{value:false});
      const request=Element.prototype.requestFullscreen;
      Element.prototype.requestFullscreen=function(...args){window.fullscreenCalls++;return request.apply(this,args)};
    },native);
    const tap=id=>page.tap('#'+id);
    const check=async name=>{
      await page.waitForTimeout(250);
      const row=await page.evaluate(()=>{
        const bounds=selector=>{const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();return {x,y,width,height}};
        return {w:innerWidth,h:innerHeight,scroll:[scrollX,scrollY,document.documentElement.scrollWidth],canvas:bounds('canvas'),
          buttons:bounds('#quick'),menu:document.getElementById('menu').hidden?null:bounds('#menu'),
          calls:window.fullscreenCalls,lang:document.documentElement.lang};
      });
      checks.push({native,name,...row});
      await page.screenshot({path:out+'/'+row.lang+'-'+name+'.jpg',quality:92});
      assert.deepEqual(row.canvas,{x:0,y:0,width:row.w,height:row.h});
      assert.deepEqual(row.scroll,[0,0,row.w]);
      for(const r of [row.buttons,row.menu].filter(Boolean)){
        assert(r.x>=0&&r.y>=0&&r.x+r.width<=row.w+1&&r.y+r.height<=row.h+1,JSON.stringify(row));
      }
      return row;
    };
    await page.goto(site.url);
    await page.waitForFunction(()=>window.v2w?.stats.frames>2&&v2w.stats.tiles===81&&!v2w.stats.pending);
    const first=await check('entry');assert.equal(first.calls,0);assert.equal(first.menu,null);
    const pose=()=>page.evaluate(()=>v2w.view().position);
    const gesture=async pairs=>{
      for(const [i,points] of pairs.entries())await cdp.send('Input.dispatchTouchEvent',{
        type:i?'touchMove':'touchStart',touchPoints:points.map(([x,y],id)=>({x,y,id}))});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    const initial=await pose();
    await gesture([[[128,352]],[[152,362]],[[189,382]]]);assert.notDeepEqual(await pose(),initial);
    const before=await pose();
    await gesture([[[100,280],[240,280]],[[74,280],[265,280]],[[48,280],[301,280]]]);
    assert.notDeepEqual(await pose(),before);assert(!await page.isVisible('#menu'));
    await page.setViewportSize({width:390,height:688});
    await page.waitForTimeout(450);await tap('browse');await page.waitForSelector('#menu.library',{timeout:4000});await check('library');await tap('back');
    await page.setViewportSize({width:844,height:390});
    await page.addStyleTag({content:'main{--left:47px;--right:40px;--bottom:24px;--top:16px}'});
    await page.waitForTimeout(300);await tap('actions');await tap('genesis');
    const land=await check('insets');
    assert(land.buttons.x+land.buttons.width<=804&&land.buttons.y>=16);
    assert(land.menu.x>=47&&land.menu.x+land.menu.width<=804&&land.menu.y+land.menu.height<=366);
    await tap('back');await tap('views');await tap('view-flight');
    if(await page.isVisible('#menu'))await page.keyboard.press('Escape');
    if(await page.isVisible('#menu'))await page.keyboard.press('Escape');
    await page.locator('#pilot button').first().waitFor();
    const {x,y}=await page.locator('#pilot button').first().boundingBox();
    const start=await pose();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+20,y:y+20,id:1}]});
    await page.waitForTimeout(320);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.notDeepEqual(await pose(),start);assert.equal(await page.evaluate(()=>v2w.keys.size),0);
    await tap('actions');
    if(native){
      await tap('fullscreen');
      await page.waitForFunction(()=>document.fullscreenElement);
      await tap('actions');await tap('fullscreen');await page.waitForFunction(()=>!document.fullscreenElement);
    }else {assert(!await page.isVisible('#fullscreen'));await page.keyboard.press('Escape')}
    await page.setViewportSize({width:390,height:844});
    await page.waitForTimeout(300);await tap('info');await tap('language');
    const end=await check('switch');assert.notEqual(end.lang,first.lang);assert.equal(end.calls,Number(native));
    await page.close();
  }
  assert.deepEqual(errors,[]);result.pass=true;
}catch(e){errors.push(e.message);throw e}
finally{fs.writeFileSync(out+'/viewport.json',JSON.stringify(result,null,2));await browser.close();site.close()}
