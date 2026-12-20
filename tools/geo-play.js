// Exercise the same entry points in a built tree, on Pages or with the
// browser offline and a file:// Open.html entry.
import {chromium,firefox} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {serve} from '../src/server.js';
const [dir='dist',out='playtest/geography',kind='full',projects='examples/cases']=process.argv.slice(2);
const offline=fs.existsSync(path.join(dir,'Open.html'));
const live=/^https:\/\//.test(dir);
const site=live||offline?null:await serve(dir);
const base=offline?pathToFileURL(path.resolve(dir,'Open.html')).href:live?dir:site.url+'/';
fs.mkdirSync(out,{recursive:true});
const browser=kind==='firefox'?await firefox.launch({firefoxUserPrefs:{'webgl.force-enabled':true}}):
  await chromium.launch({channel:'chromium',args:process.env.D3D?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']});
const touch=kind==='touch';
const page=await browser.newPage({offline,hasTouch:touch,locale:touch?'en-US':'zh-CN',
  viewport:touch?{width:403,height:840}:{width:1180,height:730}});
const errors=[],shots=[],results=[],record={browser:browser.version(),offline,live,kind,shots,errors,results};
const log=()=>fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(record,null,2));
page.on('pageerror',e=>errors.push(e.message));
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,130))});
page.on('request',r=>{if(offline&&/^https?:/.test(r.url()))errors.push(r.url())});
page.setDefaultTimeout(50000);
const click=id=>touch?page.tap('#'+id):page.click('#'+id);
const esc=()=>page.keyboard.press('Escape');
const ready=async()=>{
  await page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&v2w.stats.frames>2);
  await page.waitForTimeout(280);
};
const home=async(id,seed)=>{
  await page.goto(base+'?world='+id+'&seed='+seed+'&lang='+(touch?'en':'zh'));await ready();
  assert.equal(await page.evaluate(()=>v2w.project.theme),id);
};
const shot=async name=>{
  await page.waitForTimeout(140);
  const bytes=await page.screenshot({path:path.join(out,name+'.jpg'),quality:91});
  assert.ok(bytes.length>6000);
  const info=await page.evaluate(()=>({world:v2w.project.theme,seed:v2w.project.seed,
    camera:v2w.view(),triangles:v2w.stats.triangles,tiles:v2w.stats.tiles,bytes:v2w.stats.bytes}));
  shots.push({name,...info});log();console.log(name,info.triangles);
};
const disk=async id=>{
  const [file]=await Promise.all([page.waitForEvent('download'),click(id)]);
  return JSON.parse(fs.readFileSync(await file.path(),'utf8'));
};
const reference=async(file)=>{
  await click('browse');await click('references');
  await page.setInputFiles('#menu input[type=file]',file);
  await click('extract-scene');await page.waitForSelector('#compile-scene');
};
try{
  for(const [id,seed] of [['snowmelt',66107],['estuary',8131]]){
    await home(id,seed);
    await shot(id+'-orbit');
    await click('actions');await click('inspector');await shot(id+'-survey');
    await click('layer-collision');await click('layer-tunnels');await esc();await esc();
    await shot(id+'-solid');
    await click('actions');await click('inspector');await click('layer-collision');await click('layer-tunnels');await esc();await esc();
    if(kind==='full'){
      for(const mode of ['overview','surface','lower','section','lake','mouth','deep','shaft',...(id==='estuary'?['market','portal']:[])]){
        await click('actions');await click('views');
        await click((['overview','surface','section','lower'].includes(mode)?'view-':'stop-')+mode);
        if(mode==='section'){await esc();await esc()}
        await ready();await shot(id+'-'+mode);
      }
      await home(id,721823);
      await shot(id+'-other');
    }
  }
  await click('browse');await page.waitForTimeout(400);await shot('library');await esc();
  await click('actions');await click('genesis');await page.fill('#gen-erosion','0.78');await ready();
  await click('compare');await ready();await click('compare');await ready();
  await click('undo');await ready();await click('redo');await ready();
  await click('save-genesis');await page.reload();await ready();
  assert.equal(await page.evaluate(()=>v2w.project.rules.erosion),.78);
  if(kind!=='firefox'){
    for(const file of kind==='full'||kind==='offline'?['meanders.jpg','district.glb','reference.mp4']:['meanders.jpg']){
      await reference('examples/'+file);
      const g=await disk('save-scene');
      assert.ok(g.nodes.length>=5&&g.edges.length>3);
      await shot(file.split('.')[0]+'-graph');
      await click('compile-scene');await ready();
      await page.waitForFunction(()=>v2w.project.sources[0]?.kind==='scene');
      const before=await page.evaluate(()=>v2w.project.rules.plan[0]);
      await shot(file.split('.')[0]+'-compiled');
      await click('actions');await click('genesis');await click('edit-scene');
      await page.fill('#node-w',String(before.w>84?74:before.w+3));
      await page.locator('#node-w').blur();
      await click('compile-scene');await ready();
      assert.notEqual(await page.evaluate(()=>v2w.project.rules.plan[0].w),before.w);
      await click('undo');await ready();
      assert.equal(await page.evaluate(()=>v2w.project.rules.plan[0].w),before.w);
      await click('redo');await ready();await click('save-genesis');await page.reload();await ready();
      assert.notEqual(await page.evaluate(()=>v2w.project.rules.plan[0].w),before.w);
      results.push({file,objects:g.nodes.length,edges:g.edges.length,shots:g.shots.length,direction:g.sources[0].direction});
      log();
    }
  }
  if(kind==='full'){
    for(const key of ['meanders','district','reference']){
      const p=path.join(projects,key,'project.json');
      await click('browse');await click('import');await page.setInputFiles('#menu input[type=file]',p);
      const expected=JSON.parse(fs.readFileSync(p));
      await page.waitForFunction(d=>v2w.project.sources[0]?.graph?.sources[0]?.sha256===d,expected.sources[0].graph.sources[0].sha256);
      await ready();
      assert.deepEqual(await page.evaluate(()=>v2w.project.rules),expected.rules);
      await shot(key+'-agent');await page.evaluate(()=>v2w.pose('overview'));await ready();await shot(key+'-plan');
    }
  }
  assert.deepEqual(errors,[]);
  record.pass=true;
}catch(e){
  record.pass=false;record.message=e.message;
  console.log(await page.locator('#notice').innerText().catch(()=>''));await page.screenshot({path:path.join(out,'failure.jpg')}).catch(()=>{});
  throw e;
}finally{log();await browser.close();await site?.close()}
