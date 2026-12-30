import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {makeProject,readProject,makeAtlasProject,flightRegion,planPassage,crossingForecast,runCourse,flyCourse} from 'v2wpro';
import {makeAtlas,readAtlas,reviseAtlas,atlasIdentity,atmosphereAt,atlasTile,atlasKey,readAtlasKey,
  atlasPath,atlasSurvey} from 'v2wpro/memory';
import {cosmosTile} from 'v2wpro/cosmos';
import {dirtyTiles} from '../src/incremental.js';
import {consumeRegion} from '../src/moving-region.js';
import {libraryKey,loadLibrary,writeLibrary} from '../src/project.js';
import {packet} from '../src/landscape.js';
import {inspector,packetKey} from '../src/survey.js';
import {syncAtlas} from '../src/project.js';

const clone=o=>JSON.parse(JSON.stringify(o));
const fresh=()=>makeAtlas('shipyard',8131);
const zone={kind:'zone',x:0,z:0,intensity:.11};
const style={kind:'style',x:-1,z:0,radius:2,uplift:2,industry:0,canopy:.93,mist:.7};
test('0.14 coast, rigid sample and shelves preserve identities independently',()=>{
  const old={...makeProject('highport',7),generator:'v2w-cosmos/1@0.14.0'};
  assert.deepEqual(readProject(old),old);
  assert.deepEqual(packet({...old,x:1,z:-1,far:false,rules:{}}),cosmosTile('highport',7,1,-1));
  const key='v2w.library.toposemantics.cosmogenesis.1',raw=JSON.stringify([{id:'old',project:old}]);
  const cells=new Map([[key,raw]]),store={getItem:k=>cells.get(k)??null,setItem:(k,v)=>cells.set(k,v)};
  assert.deepEqual(loadLibrary(store).entries[0].project,old);
  const project=makeAtlasProject(fresh());
  writeLibrary(store,[{id:'new',project}],null);
  assert.deepEqual(loadLibrary(store).entries[0].project,project);
  assert(cells.has(libraryKey));assert.equal(cells.get(key),raw);
  const rigid=JSON.parse(readFileSync('contracts/rigid-region-0.14.0.json'));
  assert.deepEqual(consumeRegion(rigid).region,rigid);
  assert.deepEqual(readAtlasKey(atlasKey('strait')),{theme:'strait'});
  for(const key of ['v2w014-shipyard','v2w015-__proto__','v2w015-strait ',null])assert.equal(readAtlasKey(key),null);
});
test('external history is checked in both directions, new edits branch after restart',()=>{
  const a=fresh(),b=reviseAtlas(a,style),c=reviseAtlas(b,zone);
  const d=reviseAtlas(c,{kind:'style',x:-1,z:0,clear:true});
  const old=reviseAtlas(readAtlas(clone(d)),{kind:'undo'});
  assert.equal(atlasIdentity(old),atlasIdentity(c));
  assert.equal(atlasIdentity(reviseAtlas(old,{kind:'redo'})),atlasIdentity(d));
  assert.equal(reviseAtlas(old,{...style,uplift:.51}).future.length,0);
  const p=makeAtlasProject(old);
  assert.deepEqual(readProject(clone(p)),p);
  const invalid=clone(old);invalid.future[0].prior.radius=6;
  assert.throws(()=>readAtlas(invalid),/inconsistent/);
  const bad=clone(old);bad.past[1].next.intensity=1;
  assert.throws(()=>readAtlas(bad),/inconsistent/);
  assert.throws(()=>readProject({...p,generator:'v2w-cosmos/1@0.14.0'}),/binding/);
  assert.throws(()=>readProject({...p,rules:{...p.rules,hull:4}}),/binding/);
  assert.throws(()=>readProject({...p,seed:9}),/binding/);
  assert.throws(()=>{old.styles[0].canopy=.1},TypeError);
  const global=syncAtlas({...p,rules:{...p.rules,hull:4}});
  assert.equal(global.atlas.rules.hull,4);assert.equal(global.atlas.future.length,1);
  assert.equal(syncAtlas({...global,seed:51}).atlas.visits.length,0);
});
test('memory limits persist actual edits and never evict a district to make room',()=>{
  let a=fresh();
  for(let i=0;i<96;i++)a=reviseAtlas(a,{...zone,x:i});
  assert.throws(()=>reviseAtlas(a,{...zone,x:96}),/districts/);
  for(let i=0;i<48;i++)a=reviseAtlas(a,{...style,x:i});
  assert.throws(()=>reviseAtlas(a,style),/capacity/);
  assert.equal(a.past.length,32);
  const identity=atlasIdentity(a);
  for(let tick=0;tick<270;tick++)a=reviseAtlas(a,{kind:'visit',x:-45000000,z:tick,tick});
  a=reviseAtlas(a,{kind:'clock',tick:5777,traffic:.31});
  const restored=readAtlas(clone(a));
  assert.equal(restored.visits.length,256);assert.equal(restored.visits.at(-1).tick,14);
  assert.equal(restored.styles.length,48);assert.equal(restored.rules.districts.length,96);
  assert.equal(restored.tick,5777);assert.equal(restored.traffic,.31);
  assert.equal(atlasIdentity(restored),identity);
  assert.throws(()=>reviseAtlas(a,{kind:'clock',tick:NaN,traffic:42}));
  for(const s of [{radius:.1},{radius:33},{storm:2},{industry:NaN},{canopy:null},{x:50000001}])
    assert.throws(()=>reviseAtlas(a,{...style,...s}));
});
function border(t,d,u){
  const points=new Set(),p=t.positions;
  for(let i=0;i<p.length;i+=3)if(p[i+d]===u)points.add(p[i+1]+','+p[i+2-d]);
  return points;
}
test('compact independent fields blend continuously at signed world seams and a distant return',()=>{
  for(const [x,z] of [[-1,0],[0,-1],[44123561,-45123603]]){
    const a=reviseAtlas(fresh(),{...style,x,z}),u=(x+.5)*220,v=(z+.5)*220;
    const weather=atmosphereAt(a,u,v);
    assert.equal(weather.uplift,style.uplift);
    assert.equal(atmosphereAt(reviseAtlas(a,{...style,x:x+1,z,warmth:.3,uplift:2}),u,v).uplift,2);
    const b=reviseAtlas(a,{kind:'style',x:x+1,z,warmth:.2,radius:4});
    assert.equal(atmosphereAt(b,u,v).uplift,weather.uplift);
    assert.notEqual(atmosphereAt(b,u,v).warmth,weather.warmth);
    const near=atlasTile(b,x,z);
    for(const d of [0,2])assert.deepEqual(border(near,d,220),border(atlasTile(b,x+(d===0),z+(d===2),true),d,0));
    assert(near.positions.every(Number.isFinite));
    assert.deepEqual(atlasTile(readAtlas(clone(b)),x,z),near);
    assert(Number.isFinite(atlasSurvey(b,u,v).height));
    assert.deepEqual(atmosphereAt(b,u+2200,v),atmosphereAt(fresh(),u+2200,v));
  }
});
test('local age and verticality alter roof geometry while retaining the shipping and sky lanes',()=>{
  const a=fresh(),b=reviseAtlas(a,{kind:'style',x:0,z:0,radius:4,age:1,verticality:1.5,industry:1,fractures:.93,baySpacing:19});
  assert.notDeepEqual(atlasTile(a,0,0).positions,atlasTile(b,0,0).positions);
  for(const z of [-2,-1,0]){
    const tile=atlasTile(b,0,z);
    const p=tile.positions;
    for(let i=0;i<p.length;i+=3)assert(p[i+1]<255);
    for(let i=0;i<p.length;i+=9){
      const xy=[p[i],p[i+3],p[i+6]],y=[p[i+1],p[i+4],p[i+7]];
      assert(Math.max(...xy)<48||Math.min(...xy)>64||Math.max(...y)<=0||Math.min(...y)>=12);
    }
  }
});
test('edited triangles are used by the worker, inspector and fixed export, without remote changes',()=>{
  const a=fresh(),b=reviseAtlas(a,style),left=makeAtlasProject(a),right=makeAtlasProject(b);
  assert.deepEqual(dirtyTiles(left,makeAtlasProject(reviseAtlas(a,zone))),new Set(['0,0']));
  const changed=dirtyTiles(left,right);
  assert(changed.has('-1,0')&&!changed.has('4,4'));
  assert.deepEqual(atlasTile(a,4,4),atlasTile(b,4,4));
  const target=atlasTile(b,-1,0);
  assert.notDeepEqual(target.positions,atlasTile(a,-1,0).positions);
  assert.deepEqual(packet({...right,x:-1,z:0,far:false}).positions,target.positions);
  assert.deepEqual(inspector(right).tile(-1,0).positions,target.positions);
  assert.notEqual(packetKey(left,a.rules,-1,0),packetKey(right,b.rules,-1,0));
  const after=flightRegion(right);
  assert.notDeepEqual(flightRegion(left).bytes,after.bytes);
  assert.deepEqual(flightRegion(readProject(clone(right))).bytes,after.bytes);
});
test('a forecast hit between samples forces a later passage and incomplete predictions remain unknown',()=>{
  const a=fresh(),o=crossingForecast(a)[0],p=planPassage(a,[o]);
  assert.equal(p.trials[0].status,'BLOCKED');
  assert.equal(p.status,'CLEAR');assert(p.choice.delay>0&&p.choice.tightest.margin>0);
  assert.equal(p.outside,'UNKNOWN');
  const cross={...o,origin:atlasPath(a)(-265),velocity:[0,0,0],radius:.2};
  assert.equal(planPassage(a,[cross]).status,'BLOCKED');
  assert.equal(planPassage(a,[{...o,through:1}]).status,'UNKNOWN');
  const prefix={...cross,origin:atlasPath(a)(172),through:.065};
  const first=planPassage(a,[prefix],{fractions:[1],delays:[0]}).trials[0];
  assert.equal(first.status,'BLOCKED');
  assert(first.blockedBy.at<=prefix.through&&first.blockedBy.upperMargin<0);
  const short=planPassage(a,[{...prefix,through:.025}],{fractions:[1],delays:[0]}).trials[0];
  assert.equal(short.status,'UNKNOWN');assert.equal(short.blockedBy,null);
  assert(short.tightest.at<=.025&&short.tightest.margin>0);
  const uncertain={...prefix,id:'uncertain',drift:100,origin:atlasPath(a)(173)};
  const both=planPassage(a,[uncertain,prefix],{fractions:[1],delays:[0]}).trials[0];
  assert.equal(both.status,'BLOCKED');
  assert.equal(both.tightest.id,uncertain.id);assert.equal(both.blockedBy.id,prefix.id);
  assert.throws(()=>planPassage(a,[{...o,velocity:[1,NaN,0]}]));
  assert.throws(()=>planPassage(a,[o,o]));assert.throws(()=>planPassage(a,[],{delays:[-1]}));
});
test('three scripted pilots, observed impact, adaptive retry and replayable elite flights',()=>{
  const a=fresh(),{trials,atlas}=runCourse(a,6);
  assert.deepEqual(trials.map(t=>t.flight.strategy),['manual','guide','glide','manual','guide','glide']);
  assert.equal(trials[0].status,'FINISHED');assert(trials[1].flight.passed>trials[0].flight.passed);
  assert.equal(trials[2].status,'IMPACT');
  assert(trials[2].witness&&trials[5].controls.lead>trials[2].controls.lead);
  assert.equal(trials[5].reason,'recovery');
  const flight=trials[2].flight;
  assert.deepEqual(flyCourse(readAtlas(clone(trials[2].atlas)),flight.strategy).flight,flight);
  assert(atlas.archive.some(r=>r.impacts)&&atlas.archive.some(r=>!r.impacts));
  assert.equal(reviseAtlas(a,{kind:'flight',flight}).archive.length,1);
  assert.throws(()=>reviseAtlas(a,{kind:'flight',flight:{...flight,seed:4}}));
  assert.throws(()=>reviseAtlas(a,{kind:'flight',flight:{...flight,nearFraction:1.1}}));
});

test('a close left subinterval does not conceal a proven hit on the other half',()=>{
  const {trials}=runCourse(makeAtlas('strait',56791),3);
  const failed=trials[2];
  assert.equal(failed.status,'IMPACT');
  const {point}=failed.witness;
  assert(inspector(makeAtlasProject(failed.atlas)).distance(...point)<=failed.atlas.rules.hull);
});

// Computed with the untouched 0.14.0 tarball, independently of this module.
// Cover both full-detail and proxy cells. Project identity alone is not
// enough to detect a changed shape in an old replay.
test('0.14 snapshots retain the original positions, colours and water',()=>{
  for(const [theme,seed,expected] of [
    ['shipyard',8131,'d108ed82a79997b92271a38d52782aca905561750810ac3d0da4a583ff9f100b'],
    ['strait',56791,'43fe1b24443a592325458976876fb54ca6741e601cd89ca31aec086a52102997'],
    ['highport',66107,'4717c21ef1a9b020b35ff065e75ce6d8e29ac46d7b749be225d1a98c7cf467f1']
  ]){
    const digest=createHash('sha256');
    for(const [x,z,far] of [[0,0,false],[-1,-1,false],[1,0,true]]){
      const tile=cosmosTile(theme,seed,x,z,far);
      for(const buffer of [tile.positions,tile.colors,tile.liquid])digest.update(buffer);
    }
    assert.equal(digest.digest('hex'),expected);
  }
});
