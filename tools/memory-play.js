// Exercise the same worker, edits and downloads as a user on the local build
// or a deployed release. Original contact at tick 589 is from v0.13.0.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {serve} from '../src/server.js';
import {readAtlas,readProject,atlasIdentity,flightRegion,parseTidalRepair} from '../sdk.js';

const [site='dist',out='playtest/memory']=process.argv.slice(2);
const live=site.startsWith('https://'),server=live?null:await serve(site),base=live?site:server.url;
const browser=await chromium.launch({channel:'chromium',args:process.env.D3D?['--use-angle=d3d11','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader']});
mkdirSync(out,{recursive:true});
const row={base:live?site:'local',browser:browser.version(),errors:[]};
const page=await browser.newPage({viewport:{width:824,height:510}});
try{
  page.setDefaultTimeout(180000);
  page.on('pageerror',e=>{console.error(e.message);row.errors.push(e.message)});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());row.errors.push(m.text())}});
  const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&v2w.stats.frames>2&&!v2w.stats.lastFailure);
  const click=id=>{console.log(id);return page.locator('#'+id).click()};
  const hashes=()=>page.evaluate(()=>v2w.fingerprints());
  const atlas=async()=>readAtlas(await page.evaluate(()=>v2w.project.atlas));
  const download=async id=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click(id)]);
    return readFileSync(await file.path());
  };
  const move=async(id,value)=>page.locator('#'+id).evaluate((input,n)=>{
    input.value=n;input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('change'));
  },String(value));
  await page.goto(base+'?world=shipyard&lang=zh');await ready();
  const first=await hashes();
  row.software=await page.evaluate(()=>v2w.stats.software);row.generator=(await atlas()).generator;
  await click('actions');await click('genesis');await click('world-memory > summary');
  await move('brush-uplift',1.88);await move('brush-warmth',-.36);await move('brush-canopy',.91);
  await click('paint-style');await ready();
  const changed=await hashes();
  row.changed=Object.keys(changed).filter(id=>changed[id]!==first[id]);
  assert(row.changed.length>0&&row.changed.length<81);
  await click('remember-here');await move('traffic',.79);
  await click('save-genesis');await page.reload();await ready();
  assert.deepEqual(await hashes(),changed);
  await click('actions');await click('genesis');await click('world-memory > summary');
  const saved=readAtlas(JSON.parse(await download('save-atlas')));
  row.traffic=saved.traffic;row.visits=saved.visits.length;
  assert.equal(row.traffic,.79);assert.equal(row.visits,1);
  await click('undo-local');await ready();assert.deepEqual(await hashes(),first);
  await click('redo-local');await ready();assert.deepEqual(await hashes(),changed);
  assert.equal(atlasIdentity(saved),atlasIdentity(await atlas()));row.localUndo=true;
  await click('flight-lab > summary');await click('plan-passage');
  row.passage=await page.locator('#passage-result').innerText();
  assert.match(row.passage,/BLOCKED.*CLEAR/);
  assert.match(await page.locator('#passage-witness').innerText(),/crossing.*≤ -/);
  const passage=JSON.parse(await download('save-passage'));
  row.hit=passage.trials[0].blockedBy;
  assert.equal(row.hit.id,'crossing');assert(row.hit.upperMargin<0);
  assert.equal(passage.choice.blockedBy,null);assert(passage.choice.tightest.margin>0);
  await click('run-course');await page.locator('#take-trial-1').waitFor();
  const course=JSON.parse(await download('save-course'));
  row.flights=course.trials.map(t=>({status:t.status,strategy:t.flight.strategy,passed:t.flight.passed}));
  assert.equal(course.trials.length,3);assert.deepEqual(row.flights.map(f=>f.strategy),['manual','guide','glide']);
  await click('take-trial-1');await ready();row.archive=(await atlas()).archive.length;
  assert(row.archive>=2);
  await click('flight-lab > summary');await click('run-evolution');
  await page.locator('#save-evolution').waitFor();
  const evolution=JSON.parse(await download('save-evolution'));
  assert.equal(evolution.generations.length,2);
  row.transfer=evolution.generations.map(g=>({admitted:g.admitted,selected:g.selected,
    trials:g.trials.map(t=>[t.origin,t.status])}));
  assert(row.transfer[0].trials.some(([origin])=>origin==='transfer'));
  await click('apply-evolution');await ready();
  assert.deepEqual((await atlas()).archive,readAtlas(evolution.atlas).archive);
  assert((await atlas()).archive.some(t=>t.pilot));
  await click('back');await click('exchange');
  const project=readProject(JSON.parse(await download('export')));
  const bytes=await download('export-region');
  assert(bytes.equals(flightRegion(project).bytes));row.exportBytes=bytes.length;
  await click('back');await click('tidal-replay');
  await page.locator('#repair-files').setInputFiles('examples/tidal/snowmelt-original-flight.json');
  await click('solve-repair');await page.locator('#save-repair').waitFor();
  const study=JSON.parse(await download('save-repair-study'));
  assert.equal(study.status,'REPAIRED');assert.equal(study.contacts[0].tick,589);
  row.contact=study.contacts[0];row.checked=study.checked;
  assert.notDeepEqual(row.contact.intended,row.contact.actual);
  const pixel=async()=>createHash('sha256').update(await page.locator('#rib-profile').evaluate(c=>c.toDataURL())).digest('hex');
  row.clearance=await page.locator('#rib-distance').innerText();
  const image=await pixel();await click('original-rib');assert.notEqual(await pixel(),image);
  row.prior=await page.locator('#rib-distance').innerText();
  const distance=label=>Number(/· ([\d.]+) m \/ r 3\.26 m$/.exec(label)?.[1]);
  assert(distance(row.prior)<3.26&&distance(row.clearance)>3.26);
  await click('candidate-rib');assert.equal(await pixel(),image);
  assert.equal(await page.locator('#rib-distance').innerText(),row.clearance);
  await page.screenshot({path:out+'/repair.jpg',quality:89});
  const plan=JSON.parse(await download('save-repair'));
  row.repair=parseTidalRepair(plan,'snowmelt',8131);
  assert.deepEqual(row.repair,study.repair);
  row.tube=study.tube;
  assert.equal(row.tube.margin,.12);assert.equal(row.tube.challenge.witness.tick,589);
  await click('apply-repair');
  const corridor=await download('save-active-glb');
  assert.equal(corridor.toString('ascii',0,4),'glTF');
  const header=b=>JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  assert.deepEqual(header(corridor).extras.rules.edits,plan.edits);
  await click('undo-repair');
  const original=await download('save-active-glb');
  assert.deepEqual(header(original).extras.rules.edits,[]);
  assert(!corridor.subarray(28+corridor.readUInt32LE(12)).equals(original.subarray(28+original.readUInt32LE(12))));
  await page.reload();await ready();await click('actions');await click('tidal-replay');
  await click('redo-repair');
  assert.deepEqual(JSON.parse(await download('save-active-repair')),plan);
  assert(corridor.equals(await download('save-active-glb')));
  row.tidalUndo=true;
  await page.locator('#active-rib').scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/applied.jpg',quality:89});
  // Synthetic continuation of the recorded intent. Actual reflight
  // evidence comes separately from the running downstream client.
  const old=JSON.parse(readFileSync('examples/tidal/snowmelt-original-flight.json'));
  const patched={...old,format:'v2w-tidal-flight/2',generator:'v2w-stream/0.15.0',repair:plan,opening:0,
    positions:[...old.positions.slice(0,589),old.attempts[0].target],impacts:[],attempts:[],events:[]};
  await page.locator('#repair-files').setInputFiles({name:'synthetic-reflight.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(patched))});
  await click('solve-repair');await page.locator('#reflight-result').waitFor();
  const checked=JSON.parse(await download('save-repair-study'));
  assert.equal(checked.trials.length,1);assert.deepEqual(checked.repair,plan);
  assert.equal(checked.trials[0].status,'NO_CONTACT');assert.equal(checked.revision,null);
  row.syntheticReflight=checked.trials[0];
  assert.deepEqual(row.errors,[]);
  writeFileSync(out+'/browser.json',JSON.stringify(row,null,2)+'\n');
}catch(e){
  console.error(await page.locator('#notice').textContent(),await page.locator('#menu').innerText());
  await page.screenshot({path:out+'/failure.jpg'}).catch(()=>{});throw e;
}finally{await browser.close();server?.close()}
