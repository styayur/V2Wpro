import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {makeProject,readProject,geometryRules,loadLibrary,libraryKey,writeLibrary} from '../src/project.js';
import {controls,limits,themes,parameters,generateTile,generateOutlook,size} from '../stream/index.js';
import {packet,exportTiles} from '../src/landscape.js';

const sample=makeProject(themes[0],0,'群岛');
const storage=()=>{
  const m=new Map();
  return {setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k)??null};
};
test('world projects preserve camera, provenance and both historical interpreters',()=>{
  const p={...sample,view:{mode:'orbit',position:[0,12,1],target:[2,3,4],cut:0},
    sources:[{kind:'authored',brief:'valley'}]};
  assert.deepEqual(readProject(JSON.parse(JSON.stringify(p))),p);
  for(const file of ['arcade','island','gate','canopy','switchyard','continuum']){
    const ir=JSON.parse(readFileSync(new URL('../examples/'+file+'.json',import.meta.url)));
    const migrated=readProject(ir);
    assert.deepEqual(readProject(JSON.parse(JSON.stringify(migrated))).ir,ir);
  }
});
test('invalid versions, camera coordinates, hostile keys, external assets and out of domain inputs fail closed',()=>{
  for(const change of [{generator:'unknown'},{format:'v2w-project/2'},{seed:-1},{seed:2**32},
    {theme:'constructor'},{name:''},{rules:{...sample.rules,speed:Infinity}},{rules:{...sample.rules,forest:2}},
    {rules:{...sample.rules,noise:5}},{rules:{}},{sources:new Array(33).fill('x')},
    {sources:[JSON.parse('{"__proto__":{"name":"oops"}}')]},{view:{mode:'orbit',position:[0,0,0],target:[0,0,0],cut:1}}])
    assert.throws(()=>readProject({...sample,...change}));
  const ir=JSON.parse(readFileSync(new URL('../examples/arcade.json',import.meta.url)));
  ir.assets=[{uri:'assets/other.glb',source:'anonymous',license:'MIT'}];
  assert.throws(()=>readProject(ir));
  assert.throws(()=>parameters(themes[1],{forest:.2}));
});
test('library keeps a valid fallback on damaged snapshots and failed storage writes',()=>{
  const s=storage(),a=[{id:'one',project:sample,star:true}];
  writeLibrary(s,a);writeLibrary(s,[]);
  s.setItem(libraryKey,'{invalid');
  assert.equal(loadLibrary(s).recovered,true);
  assert.deepEqual(loadLibrary(s).entries[0].project,sample);
  writeLibrary(s,a);
  const old=s.getItem(libraryKey);
  assert.throws(()=>writeLibrary(s,[...a,...a]));
  assert.throws(()=>writeLibrary({...s,setItem(){throw Error('quota')}},[]));
  assert.equal(s.getItem(libraryKey),old);
});
const fingerprint=({positions,colors})=>createHash('sha256').update(positions).update(colors).digest('hex');
for(const theme of themes){
  test(theme+' exposes only rules that change real packets',()=>{
    const ids=[[0,0],[0,-3],[-2,-4],[3,3],[-8,13],[11,-23],[6,9],[4,7],[14,1],[3,-6]];
    for(const k of controls(theme)){
      const [lo,hi]=limits[k];
      function hash(x,z,n){return fingerprint(packet({theme,x,z,seed:16838,rules:{[k]:n},far:false}))}
      assert.ok(ids.some(([x,z])=>hash(x,z,lo)!==hash(x,z,hi)),k);
      assert.equal(hash(0,0,hi),hash(0,0,hi));
      assert.throws(()=>generateTile(theme,0,0,0,{[k]:hi+.01}));
    }
  });
  test(theme+' shares near and distant edges with extreme settings on both axes',()=>{
    const border=(tile,d,edge)=>{
      const set=new Set(),p=tile.positions;
      for(let i=0;i<p.length;i+=3)if(p[i+d]===edge)set.add([p[i+1],p[i+2-d]].join());
      return set;
    };
    for(const which of [0,1]){
      const rules=Object.fromEntries(controls(theme).map(k=>[k,limits[k][which]]));
      for(const seed of [0,4294967295]){
        const args={theme,seed,x:-1,z:-1,rules};
        const near=packet({...args,far:false});
        for(const d of [0,2]){
          const neighbor=packet({...args,x:d===0?0:-1,z:d===2?0:-1,far:true});
          assert.deepEqual(border(near,d,size),border(neighbor,d,0));
        }
        assert.ok(near.positions.every(Number.isFinite));
        assert.ok(generateOutlook(theme,seed,-1,-1,rules).positions.length<near.positions.length);
      }
    }
  });
}
test('physical GLB restores exact positions at the signed tile origin and omits outlooks',async()=>{
  const rules=geometryRules(sample.rules);
  const tile=packet({...sample,rules,x:-3,z:2,far:false});
  const far=packet({...sample,rules,x:-2,z:2,far:true});
  const glb=exportTiles([tile,far],sample);
  const loaded=await new GLTFLoader().parseAsync(glb.buffer,'');
  assert.equal(loaded.scene.children.length,1);
  const mesh=loaded.scene.children[0];
  assert.deepEqual(mesh.position.toArray(),[-660,0,440]);
  assert.deepEqual(mesh.geometry.attributes.position.array,tile.positions);
});
