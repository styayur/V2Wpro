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
