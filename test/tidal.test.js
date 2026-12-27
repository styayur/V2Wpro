import assert from 'node:assert/strict';
import test from 'node:test';
import {tidalKey,readTidalKey,tidalTile,tidalSpawn,tidalVersion,tidalRoute,tidalFleet} from '../stream/tidal.js';
import {studyTidalFlight} from '../sdk.js';
test('revision affects only the arch column and round trips through the shared key',()=>{
  for(const theme of ['estuary','snowmelt'])for(const seed of [0,8131,8207,4294967295]){
    const base=tidalTile(theme,seed,0,0);
    const neighbor=tidalTile(theme,seed,-1,0);
    for(const opening of [0,8,16,24]){
      assert.deepEqual(readTidalKey(tidalKey(theme,opening)),{theme,opening});
      assert.equal(tidalTile(theme,seed,-1,0,false,opening).fingerprint,neighbor.fingerprint);
      if(opening)assert.notEqual(tidalTile(theme,seed,0,0,false,opening).fingerprint,base.fingerprint);
    }
    const gates=tidalRoute(theme,seed);
    assert.equal(new Set(gates.map(g=>g.id)).size,12);
    const fleet=tidalFleet(theme,seed);
    assert.equal(new Set(fleet.map(g=>g.id)).size,3);
    assert.notDeepEqual(fleet[0].pose(0),fleet[0].pose(30));
    assert.throws(()=>fleet[0].pose(.3));
  }
  for(const key of ['v2w013-estuary-o08','v2w013-estuary-o8\n','v2w013-delta',null,'v2w013-snowmelt-o9'])
    assert.equal(readTidalKey(key),null);
});
test('reject unknown motion, altered spawn, non-canonical width and uncovered paths before creating any BVH',()=>{
  const spawn=tidalSpawn('estuary',8131).position;
  const valid={format:'v2w-tidal-flight/1',world:tidalVersion,hz:120,
    generator:'v2w-stream/0.13.0-dev.1',engine:'jielliuq/0.10.0-dev.1',theme:'estuary',
    seed:8131,positions:[spawn,spawn]};
  for(const wrong of [{hz:60},{opening:11},{engine:'other'},{world:'other'},{seed:-1},
    {positions:[{...spawn,x:spawn.x+1},spawn]},{positions:[spawn,{...spawn,z:-9000}]}]){
    assert.throws(()=>studyTidalFlight({...valid,...wrong},class {constructor(){throw Error('called')}}),/Trace identity|Outside/);
  }
});
