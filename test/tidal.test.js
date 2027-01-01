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
test('shield recovery does not erase pre-contact motion or certify a missing attempt',()=>{
  const spawn=tidalSpawn('estuary',8131).position;
  const base={format:'v2w-tidal-flight/1',world:tidalVersion,hz:120,
    generator:'v2w-stream/0.13.0-dev.1',engine:'jielliuq/0.10.0-dev.1',theme:'estuary',
    seed:8131,positions:[spawn,spawn],impacts:[1]};
  class Witness {
    addChunk({id}){if(id==='0,0')this.fixed=true}
    sweepSphere(a,b,r){
      return this.fixed&&b.y<a.y&&r>3.25?{fraction:.75,surfaceId:'deck'}:null;
    }
    dispose(){}
  }
  const run=patch=>studyTidalFlight({...base,...patch},Witness,{revise:true});
  const attempted={tick:1,target:{...spawn,y:spawn.y-1},envelope:'shield'};
  assert.deepEqual(run({}).impactAudit.unresolved,[1]);
  assert.equal(run({}).trials[0].status,'UNKNOWN');
  assert.equal(run({}).recommendation,null);
  const replay=run({attempts:[attempted]});
  assert.equal(replay.trials[0].chord,'attempted');
  assert.equal(replay.impactAudit.reproduced,1);
  assert.equal(replay.trials[0].status,'HIT');
  assert.equal(run({attempts:[{...attempted,envelope:'hull'}]}).trials[0].status,'UNKNOWN');
  for(const patch of [{impacts:[0]},{impacts:[1,1]},{impacts:[2]},{impacts:null},
     {attempts:[{...attempted,target:{...spawn,y:0}}]},{attempts:[{...attempted,tick:2}]},
     {attempts:[{...attempted,envelope:'world'}]}])assert.throws(()=>run(patch),/Invalid impact/);
});

test('identify the surface inside a mixed cell before editing its opening',()=>{
  const theme='snowmelt',seed=8131,spawn=tidalSpawn(theme,seed).position;
  const record={format:'v2w-tidal-flight/1',world:tidalVersion,hz:120,theme,seed,
    generator:'v2w-stream/0.13.0-dev.1',engine:'jielliuq/0.10.0-dev.1',positions:[spawn,spawn]};
  const tile=tidalTile(theme,seed,0,0);
  function hit(kind){
    const span=tile.spans.find(s=>s.id.includes(kind));
    const i=3*span.first,p=tile.positions;
    const [x,y,z]=[0,1,2].map(k=>(p[i+k]+p[i+k+3]+p[i+k+6])/3);
    class Witness {
      revisions=0;
      addChunk({id}){if(id==='0,0')this.revisions++}
      sweepSphere(){return this.revisions===1?{point:{x,y,z},fraction:.5,surfaceId:'0,0'}:null}
      dispose(){}
    }
    return studyTidalFlight(record,Witness,{revise:true});
  }
  const road=hit('.crossing.');
  assert.equal(road.trials[0].feature,'snowmelt.8131.crossing.0');
  assert.equal(road.trials[0].editable,false);
  assert.equal(road.revision,null);
  assert.equal(road.trials.length,1);
  assert.equal(hit('.tidal.').recommendation,8);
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

test('the worker entry is the SDK study and validates four geometry-identical packages and their corresponding engines', async()=>{
  const study=await import('../stream/study.js');
  assert.equal(study.studyTidalFlight,studyTidalFlight);
  const theme='snowmelt',seed=8131,spawn=tidalSpawn(theme,seed).position;
  class Empty {addChunk(){}sweepSphere(){return null}dispose(){}}
  const trial=(generator,engine='jielliuq/0.10.0-dev.1')=>study.studyTidalFlight({format:'v2w-tidal-flight/1',world:tidalVersion,
    hz:120,theme,seed,engine,positions:[spawn,spawn],generator},Empty);
  assert.deepEqual(trial('v2w-stream/0.13.0-dev.1'),trial('v2w-stream/0.13.0-dev.2'));
  assert.throws(()=>trial('v2w-stream/0.13.0-dev.3'),/Trace identity/);
  const corrected='jielliuq/0.10.0-dev.2';
  const target='jielliuq/0.10.0';
  assert.throws(()=>trial('v2w-stream/0.13.0',corrected),/Trace identity/);
  assert.throws(()=>trial('v2w-stream/0.13.0-dev.3',target),/Trace identity/);
  assert.deepEqual(trial('v2w-stream/0.13.0-dev.3',corrected),trial('v2w-stream/0.13.0',target));
  assert.throws(()=>trial('v2w-stream/0.13.0-dev.2',corrected),/Trace identity/);
  assert.deepEqual(trial('v2w-stream/0.13.0-dev.1'),trial('v2w-stream/0.13.0-dev.3',corrected));
});

import {readFileSync} from 'node:fs';
import {ChunkedWorldAdapter} from 'jielliuq/three';
import {repairTidalFlights} from '../stream/repair.js';

test('reflight binds the exact local patch and cannot enter the original solver or global opening search',()=>{
  const old=JSON.parse(readFileSync('examples/tidal/snowmelt-original-flight.json'));
  const {theme,seed}=old;
  const repair={format:'v2w-tidal-repair/1',theme,seed,opening:0,
    edits:[{cell:-1,side:1,rib:0,shift:2.10,lift:-.15}]};
  // Synthetic extra chord follows the *intended* endpoint from tick 589.
  // It must collide without the shifted rib and clear with the local patch.
  const positions=[...old.positions.slice(0,589),old.attempts[0].target];
  const base={...old,opening:0,impacts:[],attempts:[],positions};
  const patched={...base,format:'v2w-tidal-flight/2',generator:'v2w-stream/0.15.0',repair};
  assert.equal(studyTidalFlight(base,ChunkedWorldAdapter).trials[0].status,'HIT');
  const check=studyTidalFlight(patched,ChunkedWorldAdapter,{revise:true});
  assert.deepEqual(check.trials,[{status:'NO_CONTACT',opening:0,ticks:589}]);
  assert.deepEqual(check.repair,repair);
  assert.equal(check.recommendation,null);
  assert.equal(check.revision,null);
  const wrongBank={...repair,edits:[{...repair.edits[0],side:-1}]};
  const result=studyTidalFlight({...patched,repair:wrongBank},ChunkedWorldAdapter,{revise:true});
  assert.equal(result.trials[0].status,'HIT');assert.equal(result.trials.length,1);
  class Never {constructor(){throw Error('constructed before checking identity')}}
  for(const change of [{repair:null},{repair:{...repair,seed:1}},{repair:{...repair,theme:'estuary'}},
    {repair:{...repair,edits:[...repair.edits,...repair.edits]}},{opening:8},{opening:undefined},{truncated:true},
    {generator:'v2w-stream/0.13.0'},{engine:'jielliuq/0.12.0'},{format:old.format,generator:old.generator}])
    assert.throws(()=>studyTidalFlight({...patched,...change},Never),/Trace identity/);
  assert.throws(()=>repairTidalFlights([patched],Never),/Trace identity/);
  assert.throws(()=>repairTidalFlights([{...base,repair}],Never),/Trace identity/);
});
