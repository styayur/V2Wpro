import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {pathToFileURL} from 'node:url';

const [root='dist',out='playtest/fusion']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const offline=fs.existsSync(path.join(root,'Open.html'));
const remote=root.startsWith('https://');
const site=offline||remote?null:await serve(root);
const url=offline?pathToFileURL(path.resolve(root,'Open.html')).href:remote?root:site.url;
const errors=[],report={offline,errors};
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--enable-precise-memory-info','--ignore-gpu-blocklist']});
let page;
async function open(width,height,locale='zh-CN',hasTouch=false){
  const p=await browser.newPage({viewport:{width,height},locale,hasTouch,offline});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(offline&&/^https?:/.test(r.url()))errors.push('external request')});
  p.setDefaultTimeout(45000);
  await p.goto(url);page=p;await ready();
}
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&!v2w.stats.lastFailure);
const click=id=>page.click('#'+id);
const shot=async name=>{await page.waitForTimeout(250);await page.screenshot({path:path.join(out,name+'.jpg'),quality:92})};
async function load(name){
  await click('browse');await click('import');
  await page.setInputFiles('#menu input[type=file]','examples/fusion/'+name+'/project.json');
  await page.waitForFunction(n=>v2w.project.name.includes(n),name==='basin'?'Confluence':'Citadel');await ready();
}
const save=()=>fs.writeFileSync(path.join(out,'ui.json'),JSON.stringify(report,null,2)+'\n');
try{
  await open(1366,818);
  const old='evidence/fusion/import-alpha1.json',original=JSON.parse(fs.readFileSync(old));
  await click('browse');await click('import');
  await page.setInputFiles('#menu input[type=file]',old);
  await page.waitForFunction(name=>v2w.project.name===name,original.name);await ready();
  await click('actions');await click('exchange');
  const [download]=await Promise.all([page.waitForEvent('download'),click('export')]);
  const exported=JSON.parse(fs.readFileSync(await download.path()));
  assert.deepEqual(exported.rules,original.rules);
  assert.deepEqual(exported.sources[0].graph,original.sources[0].graph);
  report.migration={producer:original.generator,exported:exported.generator,unchangedRulesAndGraph:true};
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');save();
  await load('citadel');await shot('citadel');
  const digest=()=>page.evaluate(()=>v2w.fingerprints());
  const start=await digest();
  await click('actions');await click('genesis');await click('edit-semantic');
  await page.selectOption('#semantic-object','n7');
  await page.fill('#semantic-h','65');await page.locator('#semantic-h').blur();
  await click('semantic-compile');await page.waitForSelector('#save-genesis');await ready();
  const after=await digest();
  assert.notDeepEqual(start,after);
  report.edit=await page.evaluate(()=>v2w.stats.rebuild);
  assert(report.edit.local);
  await click('undo');await ready();assert.deepEqual(await digest(),start);
  await click('redo');await ready();assert.deepEqual(await digest(),after);
  await click('compare');await ready();assert.deepEqual(await digest(),start);
  await click('compare');await ready();assert.deepEqual(await digest(),after);
  report.history=true;save();
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  // Both paths end on the identical seed, rules, camera and geometry.
  // Timings exclude the preceding warm-up and the checksum read.
  report.performance=await page.evaluate(async()=>{
    const base=structuredClone(v2w.project),other=structuredClone(base);
    other.rules.plan.at(-1).h+=8;
    const measure=async p=>{
      const t=performance.now(),count=v2w.stats.loaded;
      v2w.change(p);
      while(v2w.stats.pending){
        if(performance.now()-t>30000)throw Error('worker deadline');
        await new Promise(r=>requestAnimationFrame(r));
      }
      if(v2w.stats.lastFailure)throw Error('terrain failed');
      await new Promise(r=>requestAnimationFrame(r));
      return {ms:performance.now()-t,packets:v2w.stats.loaded-count,heap:performance.memory.usedJSHeapSize,
        geometries:v2w.stats.geometries,bytes:v2w.stats.bytes,pooled:v2w.stats.pooledBytes};
    };
    const ordered=()=>Object.fromEntries(Object.entries(v2w.fingerprints()).sort(([a],[b])=>a.localeCompare(b)));
    const before=ordered(),local=[],full=[];
    let reference;
    for(let i=0;i<6;i++){
      await measure(base);
      local.push(await measure(other));
      const diff=ordered();
      await measure({...base,seed:base.seed+1});
      full.push(await measure(other));
      reference=ordered();
      if(JSON.stringify(reference)!==JSON.stringify(diff))throw Error('local differs from full');
    }
    const repeat=[];
    for(let i=0;i<60;i++)repeat.push(await measure(i%2?other:base));
    for(let i=0;i<20;i++)v2w.change(i%2?other:base);
    await measure(other);
    if(JSON.stringify(reference)!==JSON.stringify(ordered()))throw Error('stale results');
    return {before,after:reference,local,full,repeat,worker:v2w.stats.worker,
      changed:Object.keys(before).filter(k=>before[k]!==reference[k]),resident:v2w.stats.loaded-v2w.stats.unloaded};
  });
  assert.equal(report.performance.resident,81);save();
  await click('browse');await click('references');
  await page.evaluate(()=>{
    window.importStart={t:performance.now(),heap:performance.memory.usedJSHeapSize,peak:performance.memory.usedJSHeapSize};
    window.sampleImport=setInterval(()=>{importStart.peak=Math.max(importStart.peak,performance.memory.usedJSHeapSize)},10);
  });
  await page.setInputFiles('#menu input[type=file]',['examples/meanders.jpg','examples/fusion/basin.txt']);
  await click('semantic-analyze');await page.waitForSelector('#semantic-plan');
  report.import=await page.evaluate(()=>{
    clearInterval(sampleImport);
    const end=performance.memory.usedJSHeapSize;
    return {ms:performance.now()-importStart.t,before:importStart.heap,peak:Math.max(importStart.peak,end),end};
  });
  const d=JSON.parse(await page.inputValue('#semantic-json'));
  report.fusion={kinds:d.sources.map(s=>s.kind),objects:d.objects.length,rows:d.sources[0].riverSamples?.length};
  assert.deepEqual(report.fusion.kinds,['image','text']);assert(report.fusion.rows>5);
  await page.locator('#semantic-plan').evaluate(n=>n.scrollIntoView({block:'center'}));await shot('evidence');
  await page.close();
  await open(1100,720,'en-US');await load('basin');await shot('basin');
  await click('actions');await click('inspector');await click('layer-semantic');
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');await shot('relations');
  await page.evaluate(()=>{v2w.layers.semantic=false;v2w.refresh();v2w.changeQuality('economy')});
  await shot('economy');report.scale=await page.evaluate(()=>v2w.stats.scale);await page.close();
  await open(390,844,'zh-CN',true);await load('citadel');
  await page.tap('#actions');await page.tap('#genesis');await page.tap('#edit-semantic');
  await page.locator('#semantic-plan').evaluate(n=>n.scrollIntoView({block:'center'}));
  report.touch=await page.evaluate(()=>({touch:navigator.maxTouchPoints,viewport:innerWidth,width:document.documentElement.scrollWidth}));
  await shot('touch');assert(report.touch.touch>0&&report.touch.width<=390);
  assert.deepEqual(errors,[]);report.pass=true;
}catch(e){errors.push(e.message);await shot('failure');throw e}
finally{save();await browser.close();site?.close()}
