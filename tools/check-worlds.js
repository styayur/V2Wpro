import {cosmosThemes} from '../stream/cosmos.js';
import { chromium } from 'playwright'
import { serve } from '../src/server.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { themes as legacy, geoThemes } from '../stream/index.js'
const themes=[...legacy,...geoThemes,...cosmosThemes];
const remote = process.argv[2]
const source = remote ? {url:remote,close(){}} : await serve('dist')
const output = process.argv[3] ?? (remote ? '.v2w/all-online' : '.v2w/all-local')
fs.mkdirSync(output,{recursive:true})
const base=source.url.replace(/\/$/,'')+'/'
const browser=await chromium.launch({channel:'chromium',args:process.platform==='win32'?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1240,height:780},locale:'zh-CN'})
const errors=[],results=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,100))})
page.setDefaultTimeout(remote?55000:20000)
try{
  for(const id of [...Object.keys(JSON.parse(fs.readFileSync('dist/worlds.json'))),...themes]){
    const query='?world='+id+'&lang=zh'
    await page.goto(base+query)
    await page.waitForFunction(()=>window.v2w?.stats.frames>2&&!window.v2w.stats.pending)
    const r=await page.evaluate(()=>({seed:window.v2w.seed??v2w.project.seed,version:v2w.version??v2w.project.generator,triangles:v2w.stats.triangles}))
    assert.ok(r.triangles>0)
    await page.keyboard.press('e')
    if(!themes.includes(id)){
      await page.click('#research')
      await page.waitForSelector('#archive',{state:'visible'})
      await page.keyboard.press('Escape')
    }
    await page.keyboard.press('Escape')
    await page.waitForSelector('#menu',{state:'hidden'})
    await page.screenshot({path:output+'/'+id+'.jpg',quality:86})
    results.push({id,...r})
    console.log(id,r.seed,r.triangles)
  }
  await page.goto(base+'?world=topogenesis&seed=8131')
  await page.waitForFunction(()=>window.v2w?.seed===8131)
  await page.keyboard.press('b')
  await page.click('#tab-0')
  await page.click('.slot button')
  await page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending)
  await page.keyboard.press('b');await page.click('#import')
  const f=page.locator('#menu input[type=file]')
  await f.setInputFiles({name:'rejected.json',mimeType:'application/json',buffer:Buffer.from('{"format":"v2w-project/1","__proto__":{"polluted":true}}')})
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.length>0)
  assert.equal(await page.evaluate(()=>({}).polluted),undefined)
  assert.equal(await page.evaluate(()=>window.v2w.project.theme),themes[0])
  await page.keyboard.press('Escape');await page.keyboard.press('Escape')
  await page.keyboard.press('i');await page.click('#language')
  assert.equal(await page.getAttribute('html','lang'),'en')
  await page.keyboard.press('b');await page.click('#new-world');await page.fill('#menu input[type=number]','4294967295')
  await page.click('#generate')
  await page.waitForFunction(()=>v2w.project.seed===4294967295&&!v2w.stats.pending)
  await page.keyboard.press('e');await page.click('#genesis');await page.click('details summary')
  await page.fill('#rule-json','{"width": 99}');await page.click('#apply-json')
  assert.equal(await page.evaluate(()=>v2w.project.rules.width),1)
  assert.deepEqual(errors,[])
  console.log(results.length,'worlds, attack rejection, locale, creation and invalid rules passed')
} finally{
  fs.writeFileSync(output+'/report.json',JSON.stringify({base,results,errors},null,2))
  await browser.close()
  source.close()
}
