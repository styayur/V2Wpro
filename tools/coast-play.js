// Real worker loads and UI actions. Run on a local build or an HTTPS deployment.
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {flightRegion,readProject} from '../sdk.js';
import {cosmosThemes} from '../stream/cosmos.js';
const [site='dist',out='playtest/coast']=process.argv.slice(2);
const live=site.startsWith('https://'),server=live?null:await serve(site);
const base=live?site:server.url;
const browser=await chromium.launch({channel:'chromium',args:process.env.D3D?['--use-angle=d3d11','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']});
const errors=[],rows=[];
mkdirSync(out,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:980,height:580}});
  page.setDefaultTimeout(120000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}});
  const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&v2w.stats.frames>2&&!v2w.stats.lastFailure);
  const click=id=>{console.log(id);return page.locator('#'+id).click()};
  const hash=()=>page.evaluate(()=>v2w.fingerprints());
  const download=async id=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click(id)]);
    return readFileSync(await file.path());
  };
  for(const [i,theme] of cosmosThemes.entries()){
    await page.goto(base+'?world='+theme+'&lang='+(i%2?'zh':'en'));await ready();
    const before=await hash();
    const row=await page.evaluate(()=>{
      const {software,tiles,near,triangles,bytes}=v2w.stats;
      return {theme:v2w.project.theme,seed:v2w.project.seed,software,tiles,near,triangles,bytes,generator:v2w.project.generator};
    });
    assert.equal(row.theme,theme);rows.push(row);console.log(row);
    await page.screenshot({path:out+'/'+theme+'.jpg',quality:89});
    if(process.env.WRITE_THUMBNAILS==='1'&&!live){
      const data=await page.evaluate(()=>v2w.snapshot(280));
      writeFileSync('web/thumbs/'+theme+'.jpg',Buffer.from(data.split(',')[1],'base64'));
    }
    await click('actions');await click('genesis');await click('check-coast');
    row.clearance=await page.locator('#coast-result').innerText();
    assert.match(row.clearance,/Static route clear|静态航路净空充足/);
    await page.locator('#district-density').evaluate((input,v)=>{
      input.value=v;input.dispatchEvent(new Event('change'));
    },theme==='strait'?'.94':'.16');
    await ready();
    const changed=await hash();
    assert.deepEqual(Object.keys(before).filter(k=>before[k]!==changed[k]),['0,0']);
    assert.deepEqual(await page.evaluate(()=>v2w.stats.rebuild.tiles),['0,0']);
    await click('undo');await ready();assert.deepEqual(await hash(),before);
    await click('redo');await ready();assert.deepEqual(await hash(),changed);
    await click('back');await click('exchange');
    const project=readProject(JSON.parse(await download('export')));
    const bytes=await download('export-region');
    assert(bytes.equals(flightRegion(project).bytes));
    row.exportBytes=bytes.length;
    await click('save');await page.reload();await ready();
    assert.deepEqual(await hash(),changed);
    await click('actions');await click('views');await click('stop-reach');await ready();
    assert(!('0,0' in await hash()));
    await page.keyboard.press('Escape');await ready();assert.deepEqual(await hash(),changed);
    row.editUndoReturn=true;
  }
  await click('browse');await click('references');
  await page.locator('#brief').fill('shipyard pitch 28');
  await click('infer-coast');await click('coast-build');await ready();
  assert.equal(await page.evaluate(()=>v2w.project.rules.baySpacing),28);
  assert.deepEqual(errors,[]);
  writeFileSync(out+'/browser.json',JSON.stringify({base:live?base:'local',browser:browser.version(),rows,errors},null,2)+'\n');
}finally{await browser.close();server?.close()}
