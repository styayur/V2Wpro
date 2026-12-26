// Use only UI imports, authored entry, normal controls and downloaded diagnostics.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {readDiagnostic} from 'v2wpro';
const [root,game,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const site=root.startsWith('https://')?{url:root,close(){}}:await serve(root);
const host=await serve(game+'/dist');
const build=JSON.parse(fs.readFileSync(game+'/dist/build-info.json'));
assert(!build.dirty&&build.version==='0.18.0'&&build.sourceCommit==='2de63391af87535e1068ff553feb0f05a7b8a67e');
assert.equal(build.streamEngine,'jielliuq/0.7.0');
const result={build,source:root,runs:[],errors:[]};
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
const context=await browser.newContext({viewport:{width:1200,height:760},locale:'en-US',recordVideo:{dir:out,size:{width:900,height:570}}});
const page=await context.newPage();
let pilot;
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&!v2w.stats.pending&&!v2w.stats.lastFailure);
const click=id=>page.locator('#'+id).click();
const shot=(p,name)=>p.screenshot({path:out+'/'+name+'.jpg',quality:91});
const download=async(p,id,name)=>{
  const [item]=await Promise.all([p.waitForEvent('download'),p.locator('#'+id).click()]);
  await item.saveAs(out+'/'+name);
  return fs.readFileSync(out+'/'+name);
};
context.on('page',p=>p.on('pageerror',e=>result.errors.push(e.message)));
page.on('pageerror',e=>result.errors.push(e.message));
page.setDefaultTimeout(45000);
try{
  await page.goto(site.url+'?world=estuary&seed=8131&lang=en');await ready();
  for(const [label,h] of [['before',130],['after',45]]){
    await click('actions');await click('genesis');
    await page.locator('details:has(#rule-json) summary').click();
    const rules=JSON.parse(await page.inputValue('#rule-json'));
    if(label==='before')rules.plan=[{id:'lookout',kind:'hall',x:110,z:65,w:42,d:35,h,yaw:0,lift:42}];
    else {assert.equal(rules.plan[0].h,130);rules.plan[0].h=h}
    await page.fill('#rule-json',JSON.stringify(rules,null,2));await click('apply-json');await ready();
    assert.equal(await page.evaluate(()=>v2w.project.rules.plan[0].h),h);
    await click('save-genesis');await page.keyboard.press('Escape');await page.keyboard.press('Escape');
    await page.reload();await ready();
    assert.equal(await page.evaluate(()=>v2w.project.rules.plan[0].h),h);
    await click('actions');await click('exchange');
    await download(page,'export',label+'.json');
    const bytes=await download(page,'export-region',label+'.glb');
    const sha=createHash('sha256').update(bytes).digest('hex');
    const run={label,h,sha,bytes:bytes.length};result.runs.push(run);
    console.log('Export',label,sha);
    execFileSync(process.execPath,['tools/static-motion.js',game,out+'/'+label+'.json',out+'/'+label+'.glb',out+'/'+label+'-motion.json'],{stdio:'inherit'});
    const motion=JSON.parse(fs.readFileSync(out+'/'+label+'-motion.json'));
    assert.equal(!!motion.result.obstruction,label==='before');
    if(label==='after')assert.equal(motion.result.tick,480);
    pilot=await context.newPage();pilot.setDefaultTimeout(35000);
    await pilot.goto(host.url+'/?seed=8131&gen=4');
    await pilot.waitForFunction(()=>window.__SKIMMER_SCRAPER__?.snapshot().ready);
    await pilot.keyboard.press('u');
    const library=pilot.locator('#local-world-library');
    if(!await library.evaluate(n=>n.open))await library.locator(':scope > summary').click();
    await pilot.setInputFiles('#local-world-file',out+'/'+label+'.glb');
    await pilot.click('#local-world-analyze');await pilot.locator('#local-world-config').waitFor();
    assert(!await pilot.isChecked('#local-world-manual'));
    await pilot.uncheck('#local-world-save');await pilot.click('#local-world-apply');
    await pilot.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().localWorld);
    const snapshot=()=>pilot.evaluate(()=>{const s=window.__SKIMMER_SCRAPER__.snapshot();
      return {asset:s.localWorld?.manifest.id,spawn:s.localWorld?.spawn,position:s.position,engine:s.motion.engine,t:s.runTime,impacts:s.shieldImpacts}});
    run.entry=await snapshot();assert.equal(run.entry.asset,sha);
    await pilot.click('#start-button');
    await pilot.waitForFunction(()=>window.__SKIMMER_SCRAPER__.snapshot().runTime>=4);
    run.end=await snapshot();console.log(label,run.end);
    await shot(pilot,label+'-flight');
    await pilot.keyboard.press('u');
    const diagnostic=JSON.parse(await download(pilot,'local-world-diagnostic',label+'-report.json'));
    run.feedback=readDiagnostic(diagnostic,sha,bytes.length);
    await pilot.close();pilot=null;
    await page.setInputFiles('#stream-report',out+'/'+label+'-report.json');
    await page.waitForFunction(()=>document.querySelector('#stream-result').textContent);
    run.display=await page.innerText('#stream-result');await shot(page,label+'-feedback');
    assert(run.display.includes(run.feedback.outcome));
    if(label==='before')assert(run.feedback.impacts>0);
    else {
      assert.equal(run.feedback.impacts,0);
      assert(diagnostic.trace[0].position.z-diagnostic.trace.at(-1).position.z>220);
      assert.notEqual(sha,result.runs[0].sha);
      assert.throws(()=>readDiagnostic(diagnostic,result.runs[0].sha,result.runs[0].bytes));
    }
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  }
  assert.deepEqual(result.errors,[]);result.pass=true;
}catch(error){
  result.errors.push(error.message);
  await shot(pilot??page,'failure');throw error;
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(result,null,2));
  await context.close();await browser.close();host.close();site.close();
}
