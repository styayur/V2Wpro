import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeProject,readProject,spatialQuery,flightRegion,surveyCoast} from 'v2wpro';
import {cosmosThemes,cosmosEnvelope,cosmosPath,cosmosRules,cosmosTile,cosmosKey,readCosmosKey,
  cosmosSpawn,cosmosRoute,coastSurvey} from 'v2wpro/cosmos';
import {loadLibrary,writeLibrary,libraryKey,geometryRules} from '../src/project.js';
import {dirtyTiles} from '../src/incremental.js';
import {packet} from '../src/landscape.js';
import {consumeRegion} from '../src/moving-region.js';

const extremes={designSpeed:180,turnRadius:60,acceleration:32,maneuver:1,hull:6,reaction:1.2,followHeight:5};
test('0.13 shelves, flight identities and immutable rigid packets remain readable',()=>{
  const old=readProject({...makeProject('estuary',8131),generator:'v2w-geography/1@0.13.0'});
  const key='v2w.library.toposemantics.autogenesis.1';
  const original=JSON.stringify([{id:'old',project:old}]);
  const items=new Map([[key,original]]);
  const store={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)};
  assert.deepEqual(loadLibrary(store).entries[0].project,old);
  writeLibrary(store,[],null);assert.equal(items.get(libraryKey),'[]');assert.equal(items.get(key),original);
  assert.deepEqual(loadLibrary(store).entries,[]);
  const sidecar=JSON.parse(readFileSync('contracts/rigid-region-0.13.0.json'));
  assert.deepEqual(consumeRegion(sidecar).region,sidecar);
  assert.throws(()=>readProject({...makeProject('shipyard',1),generator:'v2w-stream/1@0.13.0'}));
});

test('reject malformed coast keys, edits and unbounded controls',()=>{
  for(const key of ['v2w014-shipyard\n','v2w013-highport','v2w014-__proto__',null,{}])assert.equal(readCosmosKey(key),null);
  for(const rules of [{reaction:-1},{bogus:1},{hull:NaN},{turnRadius:Infinity},
    {districts:Array(97).fill(null)},{districts:Array(2).fill({x:0,z:1,intensity:.44})}]){
    assert.throws(()=>cosmosRules('shipyard',rules));
  }
  assert.throws(()=>cosmosTile('strait',1,0,1.5));
  assert.throws(()=>cosmosTile('strait',1,1,Infinity));
  assert.throws(()=>cosmosPath('shipyard',-1));
});

const edge=(tile,axis,threshold)=>{
  const set=new Set(),p=tile.positions;
  for(let i=0;i<p.length;i+=3)if(p[i+axis]===threshold)set.add(p[i+1]+','+p[i+2-axis]);
  return set;
};
for(const theme of cosmosThemes){
  test(theme+' · signed coastal, rail and deck boundaries survive near to far handoff',()=>{
    assert.deepEqual(readCosmosKey(cosmosKey(theme)),{theme});
    for(const [x,z] of [[-2,0],[-1,0],[0,-1],[0,0],[1,1],[4385012,-3207014]]){
      const near=cosmosTile(theme,0,x,z);
      assert.deepEqual(near,cosmosTile(theme,0,x,z));
      assert.equal(new Set(near.spans.map(s=>s.id)).size,near.spans.length);
      assert(near.spans.every(s=>s.first<s.end));
      assert(near.positions.every((v,i)=>Number.isFinite(v)&&(i%3===1||v>=0&&v<=220)));
      for(const d of [0,2]){
        const far=cosmosTile(theme,0,x+(d===0),z+(d===2),true);
        assert.deepEqual(edge(near,d,220),edge(far,d,0));
      }
    }
  });
  test(theme+' · route bounds, spawn, extreme reactions and the secondary shipping lane',()=>{
    for(const seed of [0,8131,4294967295])for(const input of [{},extremes,{designSpeed:180,acceleration:3,maneuver:.05}]){
      const rules=cosmosRules(theme,input),e=cosmosEnvelope(theme,seed,rules),path=cosmosPath(theme,seed,rules);
      assert(e.angularRate<=rules.maneuver+1e-10&&e.acceleration<=rules.acceleration+1e-10&&e.curvature*rules.turnRadius<=1+1e-10);
      const spawn=cosmosSpawn(theme,seed,rules),gate=cosmosRoute(theme,seed,rules)[0];
      assert(Math.hypot(gate.position.x-spawn.position.x,gate.position.y-spawn.position.y)<gate.radius);
      for(let z=-6800;z<=220;z+=11){
        const p=path(z),q=path(z-1),w=path(z+1);
        assert(Math.hypot(...p.map((v,k)=>q[k]+w[k]-2*v))<=e.curvature+1e-9);
        assert(p[0]-1.08*e.halfWidth>=65);
      }
    }
    const p=makeProject(theme,8131,theme,extremes),{route,outside}=surveyCoast(p);
    assert.equal(outside,'UNKNOWN');assert(route.clear&&route.margin>1&&route.metres>=2640);
    // A straight line at the deck level is in contact despite a valid designed route.
    const query=spatialQuery(p),deck=cosmosPath(theme,p.seed,extremes)(180);
    deck[1]-=cosmosEnvelope(theme,p.seed,extremes).drop;
    assert(query.probe(deck,0,query.epoch).distance<.0001);
    const field=query.field([[0,0]],query.epoch,{range:12});
    assert.equal(field.sample([56,5,105],0).status,'RESIDENT');
    assert.equal(field.sample([56,5,-1],0).status,'UNKNOWN');
    const region=flightRegion(p);
    assert.deepEqual(region.spawn,cosmosSpawn(theme,p.seed,extremes));
    const physical=packet({...p,rules:geometryRules(p.rules),x:0,z:0,far:false});
    assert.deepEqual(region.colliders[4].positions,physical.positions);
  });
}
test('district edits only rebuild the affected owner while shoreline and shared corridors persist',()=>{
  const a=makeProject('shipyard',8131),b=makeProject('shipyard',8131,'changed',{districts:[{x:0,z:0,intensity:.12}]});
  const r=geometryRules(b.rules);
  assert.deepEqual(dirtyTiles(a,b),new Set(['0,0']));
  assert.deepEqual(dirtyTiles(b,a),new Set(['0,0']));
  assert.deepEqual(readProject(JSON.parse(JSON.stringify(b))),b);
  assert.notDeepEqual(cosmosTile(b.theme,b.seed,0,0).positions,cosmosTile(b.theme,b.seed,0,0,false,r).positions);
  assert.deepEqual(cosmosTile(b.theme,b.seed,1,0),cosmosTile(b.theme,b.seed,1,0,false,r));
  assert.deepEqual(cosmosRoute(b.theme,b.seed),cosmosRoute(b.theme,b.seed,r));
  const wet=coastSurvey(a.theme,a.seed,215,25,{rain:1}),dry=coastSurvey(a.theme,a.seed,215,25,{rain:0});
  assert(wet.moisture>dry.moisture&&wet.runoff>=dry.runoff);
});
