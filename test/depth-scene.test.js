import test from 'node:test';
import assert from 'node:assert/strict';
import {depthScene,compileSemantic,verifySemantic} from '../sdk.js';

const info={file:'planes.depth.json',sha256:'4'.repeat(64)};
const packet={origin:'inferred',backend:'analytic',width:16,height:8,fx:10,fy:10,cx:7.5,cy:3.5,
  depth:Array.from({length:128},(_,i)=>i%16<8?3:8)};

test('depth discontinuities yield separate editable proxies with camera provenance',()=>{
  const doc=depthScene(packet,info);
  assert.equal(doc.objects.length,2);
  assert.equal(doc.measurements[0].metric,'UNKNOWN');
  assert.equal(doc.measurements[0].valid,128);
  assert.ok(doc.objects.every(o=>o.origin==='inferred'&&o.unknown.includes('category')));
  assert.deepEqual(verifySemantic(compileSemantic(doc).project).failures,[]);
});
test('reject blank depth and claims of measured provenance',()=>{
  assert.throws(()=>depthScene({...packet,depth:packet.depth.map(()=>0)},info),/No supported/);
  assert.throws(()=>depthScene({...packet,origin:'measured'},info),/packet/);
});
