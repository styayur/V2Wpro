import test from 'node:test';
import assert from 'node:assert/strict';
import {repairTidalFlights} from '../stream/repair.js';
import {parseTidalRepair,repairedTidalTile} from '../stream/repair-tile.js';
import {tidalTile,tidalSpawn} from '../stream/tidal.js';

const theme='snowmelt',seed=8131;
const edit={cell:-1,side:1,rib:0,shift:1.5,lift:-.25};
const plan={format:'v2w-tidal-repair/1',theme,seed,opening:0,edits:[edit]};
test('bounded local edits preserve all independent surface coordinates across LODs',()=>{
  for(const far of [false,true]){
    const a=tidalTile(theme,seed,0,-1,far),b=repairedTidalTile(theme,seed,0,-1,far,plan);
    assert.notEqual(a.fingerprint,b.fingerprint);
    assert.deepEqual(a.colors,b.colors);
    assert.deepEqual(a.spans,b.spans);
    const span=a.spans.find(s=>s.id==='snowmelt.8131.tidal.-1.1.0');
    const expected=a.positions.slice();
    for(let i=span.first*3;i<span.end*3;i+=3){expected[i]+=edit.shift; expected[i+1]+=edit.lift}
    assert.deepEqual(b.positions,expected);
    assert.deepEqual(tidalTile(theme,seed,0,0,far),repairedTidalTile(theme,seed,0,0,far,plan));
  }
});
test('unknown owners, duplicate offsets and malformed inputs never change the world',()=>{
  assert.deepEqual(parseTidalRepair(plan,theme,seed),plan);
  for(const value of [null,{}, {...plan,seed:1},{...plan,theme:'estuary'},{...plan,executable:'x'},
      {...plan,edits:[edit,edit]},...[{shift:Infinity},{lift:-5},{cell:3},{side:0},{rib:3},{cell:-4,rib:1}]
      .map(o=>({...plan,edits:[{...edit,...o}]}))]){
    assert.equal(parseTidalRepair(value,theme,seed),null);
    assert.throws(()=>repairedTidalTile(theme,seed,0,0,false,value),/Invalid/);
  }
});
test('missing intent, cross-world histories, and ambiguous bridge hits fail closed',()=>{
  const spawn=tidalSpawn(theme,seed).position;
  const trace={format:'v2w-tidal-flight/1',theme,seed,hz:120,positions:[spawn,spawn],world:'v2w-tidal/1',
    generator:'v2w-stream/0.13.0',engine:'jielliuq/0.10.0',truncated:false,impacts:[1]};
  const attempted={...trace,attempts:[{tick:1,target:{...spawn,y:spawn.y-1},envelope:'shield'}]};
  class Bridge {
    addChunk({id}){if(id==='0,0')this.loaded=true}
    sweepSphere(){return this.loaded?{fraction:.5,surfaceId:'deck'}:null}
    dispose(){}
  }
  assert.equal(repairTidalFlights([trace],Bridge).reason,'missing intent');
  assert.equal(repairTidalFlights([attempted],Bridge).reason,'uneditable or ambiguous owner');
  for(const change of [{truncated:true},{opening:8},{engine:'jielliuq/0.12.0'},{seed:36}]){
    assert.throws(()=>repairTidalFlights([trace,{...trace,...change}],Bridge));
  }
});

import {readFileSync} from 'node:fs';
import {Triangle,Vector3} from 'three';
import {ChunkedWorldAdapter} from 'jielliuq/three';
import {size} from '../stream/field.js';
const snow=JSON.parse(readFileSync('examples/tidal/snowmelt-original-flight.json'));
function watch(tile,center){
  const span=tile.spans.find(s=>s.id==='snowmelt.8131.tidal.-1.1.0');
  const p=tile.positions,t=new Triangle(),q=new Vector3(),best=new Vector3();
  let distance=Infinity;
  for(let k=span.first*3;k<span.end*3;k+=9){
    t.a.fromArray(p,k);t.b.fromArray(p,k+3);t.c.fromArray(p,k+6);
    t.closestPointToPoint(center,q);
    if(center.distanceTo(q)<distance){best.copy(q);distance=center.distanceTo(q)}
  }
  return {distance,best};
}
test('the actual Snowmelt shield loses a 2 cm reserve under a 3 cm inward perturbation',()=>{
  const center=new Vector3().copy(snow.attempts[0].target);
  center.z+=size;
  const before=watch(tidalTile(theme,seed,0,-1),center);
  assert(Math.abs(before.distance-2.748)<.001);
  for(const margin of [.02,.12]){
    const r=repairTidalFlights([snow],ChunkedWorldAdapter,{margin});
    assert.equal(r.status,'REPAIRED');
    assert.equal(r.checked,snow.positions.length);
    assert.equal(r.tube.challenge.witness.tick,589);
    assert.equal(r.tube.challenge.witness.chord,'intended');
    const tile=repairedTidalTile(theme,seed,0,-1,false,r.repair);
    const {best,distance}=watch(tile,center);
    assert(distance>3.26+margin);
    const displaced=center.clone().lerp(best,.03/distance);
    assert.equal(watch(tile,displaced).distance>3.26,margin===.12);
  }
});
test('the solver checks both banks and the whole perturbation tube, including unchanged surfaces',()=>{
  const pos=j=>({x:snow.positions[0].x-54*Math.min(1,j/609),y:snow.positions[Math.min(588,j)].y,z:180-j*.545});
  const other={...snow,positions:Array.from({length:616},(_,j)=>pos(Math.min(614,j))),impacts:[615],
    attempts:[{tick:615,target:pos(615),envelope:'shield'}],events:[]};
  const result=repairTidalFlights([snow,other],ChunkedWorldAdapter,{margin:.12});
  assert.equal(result.status,'REPAIRED');
  assert.deepEqual(result.repair.edits.map(e=>e.side),[1,-1]);
  assert.equal(result.checked,1207);
  class NearbyDeck extends ChunkedWorldAdapter {
    sweepSphere(a,b,r){
      if(this.hasChunk('0,0')&&a.z===180&&r>3.3)return {fraction:0,surfaceId:'deck'};
      return super.sweepSphere(a,b,r);
    }
  }
  const blocked=repairTidalFlights([snow],NearbyDeck,{margin:.12});
  assert.equal(blocked.status,'UNRESOLVED');assert.equal(blocked.repair,null);
  assert.throws(()=>repairTidalFlights([snow],NearbyDeck,{liftCost:NaN}),/Repair limits/);
});
test('linked runout support clears an independent 0.4 s tangent without counting it as observed motion',()=>{
  const options={runout:48,margin:.12};
  const r=repairTidalFlights([snow],ChunkedWorldAdapter,options);
  assert.equal(r.status,'REPAIRED');
  assert.equal(r.checked,snow.positions.length);
  assert.equal(r.forecast.checked,48);
  assert.equal(r.forecast.challenge.witness.chord,'projected');
  assert.equal(r.forecast.challenge.witness.from,snow.impacts[0]);
  assert.equal(r.tube.challenge.witness,null);
  assert.equal(r.repair.opening,0);
  assert.equal(r.repair.format,'v2w-tidal-repair/2');
  assert.equal(r.repair.edits.length,2);
  const [a,b]=r.repair.edits;
  assert(a.shift>5&&a.shift<=6.5);
  assert(Math.abs(a.shift-b.shift-4)<1e-8);
  assert.equal(a.lift,0);
  const tile=repairedTidalTile(theme,seed,0,-1,false,r.repair);
  const t=snow.impacts[0],p=new Vector3().copy(snow.attempts[0].target);
  const v=p.clone().sub(snow.positions[t-1]);
  p.z+=size;
  const old=repairTidalFlights([snow],ChunkedWorldAdapter,{margin:.12});
  assert(watch(repairedTidalTile(theme,seed,0,-1,false,old.repair),p.clone().addScaledVector(v,26)).distance<3.26);
  for(let j=0;j<=48;j++){
    const near=p.clone().addScaledVector(v,j);
    const {distance,best}=watch(tile,near);
    assert(distance>3.38);
    assert(watch(tile,near.lerp(best,.11/distance)).distance>3.26);
  }
  for(const edits of [[a],[{...a,shift:6.501},b],[{...a,lift:.1},b],[{...a,shift:-1},b],[a,{...b,shift:b.shift-.1}]])
    assert.equal(parseTidalRepair({...r.repair,edits},theme,seed),null);
  assert.equal(parseTidalRepair({...r.repair,format:'v2w-tidal-repair/1'},theme,seed),null);
  for(const invalid of [{runout:49},{runout:3.5},{runout:10,steering:1}])
    assert.throws(()=>repairTidalFlights([snow],ChunkedWorldAdapter,invalid),/Repair limits/);
});
