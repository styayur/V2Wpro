import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {readFileSync} from 'node:fs';
import {brief,compileSemantic,flightRegion,evidenceState,fuse,makeProject,readProject,capabilities} from 'v2wpro';
import {loadLibrary,writeLibrary,libraryKey,previousLibraryKey} from '../src/project.js';
import {consumeRegion,movingRegion} from '../src/moving-region.js';
import schema from '../schema/project-1.json' with {type:'json'};
const sample=()=>makeProject('estuary',8131);
test('Stable imports RC edits and keeps the 0.9.1 and preview shelves isolated',()=>{
  assert.equal(previousLibraryKey,'v2w.library.toposemantics.stable.1');
  assert.equal(libraryKey,'v2w.library.toposemantics.cosmogenesis.1');
  const p=compileSemantic(brief('tower')).project;
  const old={...p,generator:'v2w-geography/1@0.10.0-rc.1'};
  assert.deepEqual(readProject(old),old);
  const imported=flightRegion(old),current=flightRegion(p);
  assert.deepEqual(imported.colliders,current.colliders);
  const inspect=bytes=>{
    const end=20+new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(12,true);
    return {gltf:JSON.parse(new TextDecoder().decode(bytes.subarray(20,end))),bin:bytes.subarray(end)};
  };
  const prior=inspect(imported.bytes),next=inspect(current.bytes);
  assert.equal(prior.gltf.asset.generator,old.generator);
  assert.equal(next.gltf.asset.generator,p.generator);
  prior.gltf.asset.generator=next.gltf.asset.generator;
  assert.deepEqual(prior,next);
  const rc=JSON.parse(readFileSync('contracts/rigid-region-rc.1.json'));
  assert.equal(rc.producer,'v2w-stream/1@0.10.0-rc.1');
  assert.deepEqual(consumeRegion(rc).region,rc);
  assert.deepEqual({...movingRegion().region,producer:rc.producer},rc);
  const beta=JSON.stringify([{id:'preview',project:old}]);
  const legacy={...sample(),generator:'v2w-geography/1@0.9.1'};
  const init=JSON.stringify([{id:'earlier',project:legacy}]);
  const key='v2w.library.toposemantics.rc.1';
  const data=new Map([ [key,beta],['v2w.library.1',init] ]);
  const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const {entries}=loadLibrary(store);
  assert.deepEqual(entries.map(x=>x.id),['earlier']);
  writeLibrary(store,[...entries,{id:'imported',project:old}],null);
  assert.deepEqual(loadLibrary(store).entries.map(x=>x.project),[legacy,old]);
  assert.deepEqual(flightRegion(loadLibrary(store).entries[1].project).bytes,imported.bytes);
  assert.equal(data.get(key),beta);
  assert.equal(data.get('v2w.library.1'),init);
});
test('Beta identity and camera survive an isolated library migration',()=>{
  const valid=new Ajv().compile(schema);
  const p=compileSemantic(brief('tower')).project;
  p.generator='v2w-geography/1@0.10.0-beta.1';
  p.view={mode:'flight',position:[1,2,3],target:[4,5,6],cut:90};
  assert(valid(p));assert.deepEqual(readProject(p),p);
  assert(!valid({...p,seed:-1}));
  assert.throws(()=>readProject({...p,sources:[null]}));
  assert.throws(()=>readProject({...p,sources:[{kind:'semantic',graph:{...p.sources[0].graph,objects:[null]}}]}));
  const old=JSON.stringify([{id:'a',project:p}]),data=new Map([[previousLibraryKey,old]]);
  const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const first=loadLibrary(store),other=loadLibrary(store);
  assert.deepEqual(first.entries[0].project,p);
  writeLibrary(store,first.entries,null);
  assert.throws(()=>writeLibrary(store,other.entries,null),/CONFLICT/);
  assert.equal(store.getItem(previousLibraryKey),old);
  data.set(libraryKey,'malformed');
  assert.throws(()=>writeLibrary(store,[]),/DAMAGED/);
  assert.equal(store.getItem(libraryKey),'malformed');
});
test('the archived Beta rigid sidecar differs only in the explicit producer field',()=>{
  const beta=JSON.parse(readFileSync('contracts/rigid-region-beta.1.json'));
  assert.equal(beta.producer,'v2w-stream/1@0.10.0-beta.1');
  assert.deepEqual(consumeRegion(beta).region,beta);
  assert.deepEqual({...movingRegion().region,producer:beta.producer},beta);
});
test('flight regions bind edits to physical triangles independently of camera and project name',()=>{
  const p=sample(),a=flightRegion(p);
  assert.equal(a.format,capabilities.flight.format);
  assert.equal(a.colliders.length,9);
  assert.deepEqual(a.bytes,flightRegion({...p,name:'copy',view:{position:[10,20,3],target:[0,0,0],mode:'overview',cut:60}}).bytes);
  const changed=flightRegion({...p,rules:{...p.rules,relief:1.2}});
  assert(!Buffer.from(changed.bytes).equals(Buffer.from(a.bytes)));
  assert.notDeepEqual(changed.colliders[4].positions.slice(0,60),a.colliders[4].positions.slice(0,60));
  assert.throws(()=>flightRegion(makeProject('silk-expanse',3)),/UNSUPPORTED_REGION/);
  assert.throws(()=>flightRegion({...p,seed:NaN}));
});
test('frozen ambiguous, weak-endpoint and specified observations stay distinct',()=>{
  const weak={origin:'observed',confidence:.2,unknown:['depth']};
  const authored={origin:'specified',confidence:.95,unknown:[]};
  assert.deepEqual(evidenceState(weak),{object:'unknown',unknown:['depth'],relation:null});
  assert.equal(evidenceState({...authored,candidates:['hall','plaza']}).object,'unknown');
  assert.deepEqual(evidenceState(authored,{confidence:1},weak),{object:'specified',unknown:[],relation:'unknown'});
  assert.equal(evidenceState({...authored,origin:'observed'}).object,'inferred');
});
test('a pre-grouped graph cannot bypass registration checks',()=>{
  const d=brief('tower');
  d.sources=[{kind:'image',file:'a',sha256:'1'.repeat(64)},{kind:'image',file:'b',sha256:'2'.repeat(64)}];
  assert.throws(()=>fuse([d]),/unregistered images/);
});

test('district phrases keep order, case folding and same-line scope',()=>{
  const matched=text=>brief('Tower '+text).regions.some(x=>x.id==='district');
  assert(matched('WITHIN a District'));
  assert(matched('园区内'));
  assert(!matched('district within'));
  assert(!matched('within\ndistrict'));
  assert(!matched('within'.repeat(950)));
});
test('a denied relation field cannot change committed state or replay',async()=>{
  const {session,replay}=await import('../src/semantic-session.js');
  const d=brief('two towers connected');
  assert(d.relations.length);
  const s=session(d),scope=d.objects.map(o=>o.id);
  assert.throws(()=>s.preview({scope,edits:[{index:0,change:{extra:1}}]}),/Relation edit/);
  assert.deepEqual(s.snapshot().doc,d);
  assert.deepEqual(replay(s.export()).doc,d);
});

test('0.14 reads 0.10 without rewriting its generator, recovery copy or previews',()=>{
  const p=compileSemantic(brief('tower')).project;
  assert.equal(p.generator,'v2w-geography/1@0.14.0');
  const prior={...p,generator:'v2w-geography/1@0.10.0'};
  assert.deepEqual(readProject(prior),prior);
  assert.deepEqual(flightRegion(prior).colliders,flightRegion(p).colliders);
  assert.throws(()=>readProject({...prior,generator:'v2w-geography/1@0.12.0'}));
  const sidecar={...movingRegion().region,producer:'v2w-stream/1@0.10.0'};
  assert.deepEqual(consumeRegion(sidecar).region,sidecar);
  const old=JSON.stringify([{id:'saved',star:true,project:prior}]);
  const backup=JSON.stringify([{id:'saved',deleted:true,project:prior}]);
  const data=new Map([['v2w.library.1',old],[previousLibraryKey,old],[previousLibraryKey+'.previous',backup]]);
  const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  assert.equal(loadLibrary(store).entries[0].star,true);
  data.set(previousLibraryKey,'[]');
  assert.deepEqual(loadLibrary(store),{entries:[],recovered:false});
  data.set(previousLibraryKey,'corrupt');
  const recovered=loadLibrary(store);
  assert(recovered.recovered&&recovered.entries[0].deleted);
  writeLibrary(store,recovered.entries,null);
  assert.equal(data.get(previousLibraryKey),'corrupt');
  assert.equal(data.get(previousLibraryKey+'.previous'),backup);
  data.set(previousLibraryKey,old);
  assert.deepEqual(loadLibrary(store).entries,recovered.entries);
  writeLibrary(store,[],data.get(libraryKey));
  assert.deepEqual(loadLibrary(store),{entries:[],recovered:false});
  assert.equal(data.get(previousLibraryKey),old);
});

test('the archived 0.10.0 rigid sample is byte-bound to its own generator',()=>{
  const previous=JSON.parse(readFileSync('contracts/rigid-region-0.10.0.json'));
  assert.equal(previous.producer,'v2w-stream/1@0.10.0');
  assert.deepEqual(consumeRegion(previous).region,previous);
  assert.deepEqual({...movingRegion().region,producer:previous.producer},previous);
});
