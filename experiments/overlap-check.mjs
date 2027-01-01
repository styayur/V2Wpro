// SPDX-License-Identifier: MIT
// Exercise the real file input, parser, rule controls and build callback.
// Route every request in memory. Nothing is posted to an external service.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const [directory,executablePath]=process.argv.slice(2)
const root=fileURLToPath(new URL('..',import.meta.url))
const {outputFiles}=await build({
  stdin:{resolveDir:root,contents:`
    import {coastAction} from './web/coast-inverse.js'
    const el=id=>document.getElementById(id)
    document.body.append(coastAction(el('pictures'),el('brief'),el('result'),el('status'),p=>{
      el('spacing').textContent=String(p.rules.baySpacing)
    }))
  `},
  bundle:true,write:false,format:'iife',platform:'browser'
})
const browser=await chromium.launch({executablePath,headless:true})
try{
  const page=await browser.newPage({locale:'en-US'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.request().url()==='http://localhost/'
    ?route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8>
      <input type=file multiple id=pictures><input id=brief><div id=result></div>
      <pre id=status></pre><p id=notice></p><output id=spacing></output>`})
    :route.abort())
  await page.goto('http://localhost/')
  await page.addScriptTag({content:outputFiles[0].text})
  const files=['alignment.pairs.json','current.depth.json','reference.depth.json'].map(f=>join(directory,f))
  const input=page.locator('#pictures')
  await input.setInputFiles(files)
  await page.locator('#infer-coast').click()
  await page.locator('#coast-spacing').fill('31.25')
  const evidence=JSON.parse(await page.locator('#status').textContent())
  assert.equal(evidence.views.matched,1)
  assert.ok(evidence.components>0)
  await page.locator('#coast-build').click()
  assert.equal(await page.locator('#spacing').textContent(),'31.25')
  const bad=JSON.parse(await readFile(files[0]))
  bad.current='0'.repeat(64)
  await input.setInputFiles(await Promise.all(files.map(async (file,i)=>({
    name:['wrong.pairs.json','current.depth.json','reference.depth.json'][i],
    mimeType:'application/json',
    buffer:i?await readFile(file):Buffer.from(JSON.stringify(bad))
  }))))
  await page.locator('#infer-coast').click()
  await page.locator('#notice').filter({hasText:'matching'}).or(page.locator('#notice').filter({hasText:'registration'})).first().waitFor()
  assert.equal(await page.locator('#coast-build').count(),0)
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({browser:browser.version(),matched:evidence.views.matched,
    components:evidence.components,spacing:31.25,wrongHashRejected:true}))
}finally{await browser.close()}
