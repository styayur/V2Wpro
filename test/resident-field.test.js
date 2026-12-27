import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spatialQuery} from '../sdk.js';
import {residentField} from '../src/resident-field.js';
import {tileBounds} from '../src/tile-index.js';

const plane=(x,z,height,offset=0)=>{
  const positions=new Float32Array([offset,height,0, 220+offset,height,0, offset,height,220,
    offset,height,220, 220+offset,height,0, 220+offset,height,220]);
  return {x,z,positions,...tileBounds(positions)};
};
test('query actual owner extents, gaps, truncation and signed sphere activation',()=>{
  const f=residentField([plane(-1,0,40,60),plane(0,0,0)],5,(_,t)=>t===1?[{center:[50,35,50],radius:2}]:[],{range:25,cell:4,capacity:3});
  assert.equal(f.sample([50,35,50],0,true).lower,5);
  const bound=f.sample([50,35,50],0);
  assert.ok(bound.lower<=5&&bound.upper>=5);
  assert.equal(bound.sign,'unknown');
  const hit=f.sample([50,35,50],1);
  assert.equal(hit.sign,'inside-sphere');
  assert.equal(hit.upper,0);
  assert.deepEqual(f.sample([50,35,50],2),bound);
  assert.equal(f.stats().hits,2);
  assert.equal(f.sample([10,32,50],0).status,'RESIDENT');
  assert.equal(f.sample([210,32,50],0).status,'UNKNOWN');
  assert.equal(f.sample([50,120,50],0,true).upper,null);
  assert.equal(f.sample([50,120,50],0,true).lower,25);
  for(let i=0;i<20;i++)f.sample([50+i*4,0,50],0);
  assert.equal(f.stats().cells,3);
});
test('bounds enclose the distance on both sides of an open surface',()=>{
  const f=residentField([plane(0,0,-3)],1,()=>[],{range:30,cell:5});
  for(let i=-500;i<=500;i++){
    const d=Math.abs(i*.071+3);
    const b=f.sample([90+19*Math.sin(i),i*.071,110],0);
    assert.equal(b.status,'RESIDENT');
    assert.equal(b.sign,'unknown');
    assert.ok(b.lower<=d+1e-9&&(b.upper===null||b.upper>=d-1e-9));
  }
});
test('bind the ROI to the verified world and reject stale epochs and malformed calls',()=>{
  const p=JSON.parse(fs.readFileSync('examples/fusion/basin/project.json'));
  const query=spatialQuery(p),owners=[[0,0]];
  const field=query.field(owners,query.epoch);
  owners[0][0]=44;
  assert.equal(field.sample([110,50,110],0).status,'RESIDENT');
  assert.equal(field.sample([0,50,0],0).status,'UNKNOWN');
  for(const bad of [[],[[0,0],[0,0]],[[0,0,0]],[[0,Infinity]],[[0,-999999]],new Array(2)])
    assert.throws(()=>query.field(bad,query.epoch),/owner/i);
  assert.throws(()=>query.field([[0,0]],0),/Stale/);
  assert.throws(()=>query.field([[0,0]],query.epoch,{cell:0}),/budget/);
  assert.throws(()=>field.sample([NaN,2,3],0),/input/);
  assert.throws(()=>field.sample([110,2,110],NaN),/Time/);
  const body={id:'test',center:[110,50,110],radius:2,start:0,end:1,velocity:[20,0,0]};
  for(const velocity of [[NaN,0,0],null,new Array(3),[1e8,0,0]])
    assert.throws(()=>query.occupy([{...body,velocity}]),/budget/);
  query.occupy([body]);
  body.velocity[0]=0;
  assert.throws(()=>field.sample([110,50,110],0),/Stale/);
  const now=query.field([[0,0]],query.epoch);
  assert.equal(now.sample([110,50,110],0).sign,'inside-sphere');
  assert.equal(now.sample([110,50,110],.5).sign,'unknown');
  assert.equal(now.sample([120,50,110],.5).sign,'inside-sphere');
  assert.equal(query.probe([120,50,110],.5,query.epoch).sign,'inside-sphere');
  assert.equal(now.sample([130,50,110],1).sign,'unknown');
  query.replace(p);
  assert.throws(()=>now.sample([110,50,110],1),/Stale/);
});
