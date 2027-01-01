import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inferCoast,readProject,brief,depthViews} from 'v2wpro';
import {cosmosTile} from 'v2wpro/cosmos';
import {geometryRules} from '../src/project.js';

function cloud(sites){
  const points=[];
  for(const [x,z] of sites)for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
    for(const h of [0,16])points.push([x+2*i,h,z+2*j]);
  return {format:'v2w-points/1',units:'metres',points};
}
test('fit repeated 3D bays with a gap and a distractor, then edit the generated geometry',()=>{
  const data=cloud([[0,0],[18,24],[36,48],[72,96],[90,120],[-64,60]]);
  const {project,evidence}=inferCoast({cloud:data,text:'船坞'},8131);
  assert.equal(project.theme,'shipyard');
  assert.equal(project.rules.baySpacing,30);
  assert.deepEqual(evidence.repetition.axis,[.6,.8]);
  assert.equal(evidence.repetition.holes,1);
  assert.equal(evidence.repetition.members.length,5);
  assert.equal(evidence.metric,'declared');
  assert.deepEqual(readProject(JSON.parse(JSON.stringify(project))),project);
  const revised=inferCoast({cloud:data,text:'船坞，节距 22'});
  assert.equal(revised.project.rules.baySpacing,22);
  assert.equal(revised.evidence.override,true);
  const tile=p=>cosmosTile(p.theme,p.seed,0,1,false,geometryRules(p.rules)).fingerprint;
  assert.notEqual(tile(project),tile(revised.project));
});
test('ambiguous rows, invalid dimensions and unsupported frames cannot provide a measurement',()=>{
  const data=cloud([[0,0],[22,0],[44,0],[66,0],[0,120],[34,120],[68,120],[102,120]]);
  const {evidence}=inferCoast({cloud:data});
  assert.equal(evidence.repetition.status,'UNKNOWN');
  assert.deepEqual(evidence.repetition.alternatives.map(r=>r.pitch).sort(),[22,34]);
  assert.throws(()=>inferCoast({cloud:{...data,units:'pixels'}}));
  assert.throws(()=>inferCoast({cloud:{...data,points:[...data.points,[1,NaN,2]]}}));
  assert.throws(()=>inferCoast({text:'harbour pitch 900'}));
  assert.throws(()=>inferCoast({doc:brief('tower'),cloud:data}));
  const graph=inferCoast({doc:brief('river and forest'),text:'strait'});
  assert.equal(graph.evidence.metric,'UNKNOWN');
  assert.equal(graph.project.theme,'strait');
  const model=inferCoast({glb:readFileSync('examples/district.glb')});
  assert(model.evidence.components>0);
});
test('relative depth evidence rescales the second packet once and retains metric uncertainty',()=>{
  const packet={width:32,height:18,fx:23,fy:23,cx:15.5,cy:8.5,origin:'inferred',backend:'fixture',
    depth:Array.from({length:32*18},(_,i)=>i%32<16?2:4)};
  const base={packet,info:{file:'ref.depth.json',sha256:'b'.repeat(64)}};
  const info={file:'right.depth.json',sha256:'c'.repeat(64)};
  const pairs=[[0,0,-2],[1,0,-2],[0,1,-2],[0,1,-4],[1,0,-4],[0,0,-4]].map(p=>({local:p,world:p}));
  const registration={reference:base.info.sha256,current:info.sha256,status:'INFERRED',pairs};
  const current={...packet,depth:packet.depth.map(v=>v/1.09)};
  const run=options=>depthViews(base,[{packet:current,info,registration:{...registration,...options}}]).measurements[1];
  assert.equal(run({}).status,'UNKNOWN');
  const correction={method:'reciprocal-pnp/1',depthScale:1.09,heldOut:20,verified:17,rotationClosure:.001,translationClosure:.002};
  const result=run(correction);
  assert.equal(result.status,'INFERRED');assert.equal(result.metric,'UNKNOWN');
  assert.equal(result.links.length,2);
  assert.equal(current.depth[0],2/1.09);
  for(const invalid of [{verified:0},{depthScale:1.2},{rotationClosure:.02},{translationClosure:.01},{method:'other'}])
    assert.throws(()=>run({...correction,...invalid}),/relative depth/);
});
test('local scales preserve the raw packet, both sides need held-out rays and a measured seam',()=>{
  const width=32,height=18;
  const packet={width,height,fx:23,fy:23,cx:15.5,cy:8.5,origin:'inferred',backend:'fixture',
    depth:Array.from({length:width*height},(_,i)=>i%width<16?2:4)};
  const base={packet,info:{file:'ref.depth.json',sha256:'b'.repeat(64)}};
  const info={file:'right.depth.json',sha256:'c'.repeat(64)};
  const pairs=[[0,0,-2],[1,0,-2],[0,1,-2],[0,1,-4],[1,0,-4],[0,0,-4]].map(p=>({local:p,world:p}));
  const regions=[.91,1.09].map(scale=>({scale,heldOut:20,verified:17}));
  const registration={reference:base.info.sha256,current:info.sha256,status:'INFERRED',pairs,
    method:'local-pnp/1',axis:'y',cut:10,regions,translationClosure:.002,rotationClosure:.001,
    globalLoss:.014,localLoss:.001};
  const current={...packet,depth:packet.depth.map((d,i)=>d/regions[Number(i>=width*10)].scale)};
  const run=options=>depthViews(base,[{packet:current,info,registration:{...registration,...options}}]).measurements[1];
  const success=run({});
  assert.equal(success.status,'INFERRED');
  assert.equal(success.metric,'UNKNOWN');
  assert.equal(success.links.length,2);
  assert.equal(success.seamSupport,1);
  const coast=inferCoast({doc:depthViews(base,[{packet:current,info,registration}])});
  assert.equal(coast.evidence.views.corrected,1);
  assert.equal(coast.evidence.components,2);
  assert.equal(coast.evidence.metric,'UNKNOWN');
  const missing=depthViews(base,[{packet:current,info,registration:{...registration,status:'UNKNOWN'}}]);
  assert.throws(()=>inferCoast({doc:missing}),/no supported structures/);
  assert.equal(current.depth[0],2/.91);
  for(const bad of [{method:'other'},{cut:8},{axis:'z'},{localLoss:.009},{depthScale:1.09},
      {regions:[regions[0],{...regions[1],verified:0}]},{translationClosure:.007}])
    assert.throws(()=>run(bad),/depth/);
});

test('smooth drift uses all four quadrants and never combines two corrections',()=>{
  const width=32,height=18;
  const packet={width,height,fx:23,fy:23,cx:15.5,cy:8.5,origin:'inferred',backend:'fixture',
    depth:Array.from({length:width*height},(_,i)=>i%width<16?2:4)};
  const base={packet,info:{file:'ref.depth.json',sha256:'b'.repeat(64)}};
  const info={file:'drift.depth.json',sha256:'c'.repeat(64)};
  const pairs=[[0,0,-2],[1,0,-2],[0,1,-2],[0,1,-4],[1,0,-4],[0,0,-4]].map(p=>({local:p,world:p}));
  const regions=Array.from({length:4},()=>({heldOut:20,verified:17}));
  const registration={reference:base.info.sha256,current:info.sha256,status:'INFERRED',pairs,
    method:'drift-pnp/1',folds:4,gain:[.99,.12,.04],regions,translationClosure:.002,rotationClosure:.001,
    globalLoss:.014,localLoss:.001};
  const current={...packet,depth:packet.depth.map((d,i)=>d*(.91+.12*(i%width)/31+.04*Math.floor(i/width)/17))};
  const run=options=>depthViews(base,[{packet:current,info,registration:{...registration,...options}}]);
  const doc=run({});
  assert.equal(doc.measurements[1].links.length,2);
  assert.equal(doc.measurements[1].metric,'UNKNOWN');
  assert.deepEqual(doc.measurements[1].gain,registration.gain);
  assert.equal(inferCoast({doc}).evidence.views.corrected,1);
  assert.equal(current.depth[0],2*.91);
  for(const bad of [{folds:3},{axis:'y'},{depthScale:.93},{gain:[1,0,0]},{gain:[1,.21,-.1]},
      {gain:[1,.1,NaN]},{regions:regions.slice(1)},{regions:regions.with(3,{heldOut:20,verified:12})}])
    assert.throws(()=>run(bad),/depth/);
  assert.equal(run({gain:[1,-.12,-.04]}).measurements[1].status,'UNKNOWN');
});
