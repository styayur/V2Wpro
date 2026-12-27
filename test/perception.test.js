import test from 'node:test';
import assert from 'node:assert/strict';
import {inferGeometry,locateView,pointMap,registerScene,compileSemantic} from '../sdk.js';
const frame={width:5,height:5,fx:10,fy:10,cx:2,cy:2};
const depth=new Float32Array(25).fill(4);
const pairs=[[0,0,0],[1,0,0],[0,1,0],[0,0,1],[2,2,2]].map(([x,y,z])=>({
  local:[x,y,z],world:[3-z,y+1,x+8]}));

test('monocular inference preserves missing depth, normals, rejection and provenance',async()=>{
  const result=await inferGeometry({id:'mock',async infer(input){return {...input,depth,origin:'measured'}}},frame);
  assert.equal(result.origin,'inferred');
  assert.deepEqual([...result.normals.slice(36,39)],[0,0,1]);
  const invalid=depth.slice();invalid[11]=NaN;
  const map=pointMap({...frame,depth:invalid,backend:'mock'});
  assert.equal(map.confidence[11],0);
  assert.equal(map.normals[38],0);
  await assert.rejects(inferGeometry(null,frame,{signal:AbortSignal.abort()}),/abort/i);
});

test('localization resists one outlier, rejects collinearity and retains separate evidence',()=>{
  const bad=pairs.concat([{local:[7,1,1],world:[2,5,1]}]);
  assert.deepEqual(locateView(bad).inliers,[0,1,2,3,4]);
  assert.equal(locateView([pairs[0],pairs[0],pairs[0]]).status,'UNKNOWN');
  const det=(x,kind='beacon')=>({center:[x,0,0],kind,scale:[9,10,9],confidence:.7});
  const view=(kind,detections)=>({source:{file:kind,kind},pairs:bad,detections});
  const {doc,issues}=registerScene([view('image',[det(8),det(44)]),view('video',[det(43),det(9)]),
    view('glb',[det(8,'grove')]),view('image',[det(7),det(8)])]);
  assert.equal(doc.objects.length,2);
  assert.equal(doc.objects[0].support.length,2);
  assert.deepEqual(doc.objects[0].position,[3,1,16.5]);
  assert.equal(doc.relations[0].relation,'north');
  assert.deepEqual(issues.map(e=>e.reason),['conflicting category','ambiguous identity','ambiguous identity']);
  assert.equal(compileSemantic(doc).project.rules.plan.length,2);
});
