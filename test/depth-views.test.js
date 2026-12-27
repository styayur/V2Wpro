import test from 'node:test';
import assert from 'node:assert/strict';
import {depthViews,depthScene} from '../sdk.js';

const packet={width:32,height:18,fx:23,fy:23,cx:15.5,cy:8.5,origin:'inferred',backend:'fixture',
  depth:Array.from({length:32*18},(_,i)=>i%32<16?2:4)};
const base={packet,info:{file:'ref.depth.json',sha256:'b'.repeat(64)}};
const info={file:'right.depth.json',sha256:'c'.repeat(64)};
const pairs=[[0,0,-2],[1,0,-2],[0,1,-2],[0,1,-4],[1,0,-4],[0,0,-4]].map(p=>({local:p,world:p}));
const registration={reference:base.info.sha256,current:info.sha256,status:'INFERRED',pairs};
const view={packet,info,registration};

test('a floor and wall meeting without a depth jump stay separate',()=>{
  const width=96,height=96;
  const depth=Array.from({length:width*height},(_,i)=>{
    const y=Math.floor(i/width)-31.5;
    return y>0?Math.min(4,128/y):4;
  });
  const result=depthScene({...packet,width,height,fx:64,fy:64,cx:47.5,cy:31.5,depth},info);
  const patches=result.measurements[0].patches;
  assert.equal(patches.length,2);
  assert.ok(patches[0].normal[2]>.99&&patches[1].normal[1]>.99);
  assert.ok(patches[0].max[2]-patches[0].min[2]<.02);
  assert.ok(patches[1].max[1]-patches[1].min[1]<.02);
});

test('depth views retain first-camera IDs, require reciprocal support and abstain behind foregrounds',()=>{
  const doc=depthViews(base,[view]);
  assert.equal(doc.objects.length,2);
  assert.deepEqual(doc.objects.map(o=>o.support.length),[2,2]);
  assert.ok(doc.objects.every(o=>o.origin==='inferred'&&o.unknown.includes('metric scale')));
  const masked=depthViews(base,[{...view,packet:{...packet,depth:packet.depth.map(z=>z===4?8:z)}}]);
  assert.deepEqual(masked.objects.map(o=>o.id),doc.objects.map(o=>o.id));
  assert.equal(masked.measurements[1].links.length,1);
  assert.equal(masked.objects.filter(o=>o.support.length===1).length,1);
  const split=depthViews(base,[{...view,packet:{...packet,depth:packet.depth.map(()=>2)}}]);
  assert.deepEqual(split.measurements[1].links,[]);
  assert.equal(split.measurements[1].status,'UNKNOWN');
});
test('unresolved, swapped, repeated and unsupported views cannot add evidence',()=>{
  for(const r of [{...registration,status:'UNKNOWN'},{...registration,pairs:pairs.slice(0,3)}]){
    const d=depthViews(base,[{...view,registration:r}]);
    assert.equal(d.measurements[1].status,'UNKNOWN');
    assert.ok(d.objects.every(o=>o.support.length===1));
  }
  assert.throws(()=>depthViews(base,[view,view]),/duplicate/);
  assert.throws(()=>depthViews(base,[{...view,registration:{...registration,current:'e'.repeat(64)}}]),/wrong depth/);
  assert.throws(()=>depthViews(base,[{...view,packet:{...packet,origin:'measured'}}]),/provenance/);
});
