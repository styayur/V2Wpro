// Run with --expose-gc from the repository root.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Triangle,Vector3} from 'three';
import {spatialQuery} from '../sdk.js';
import {geometryRules} from '../src/project.js';
import {geography,basin,size} from '../stream/index.js';

const doc=JSON.parse(fs.readFileSync('examples/fusion/basin/project.json'));
const q=spatialQuery(doc);
const rules=geometryRules(doc.rules),terrain=basin(doc.theme,doc.seed,rules);
const owners=Array.from({length:9},(_,i)=>[i%3-1,Math.floor(i/3)-1]);
const options={cell:4,range:40,capacity:4096};
function processBytes(){
  global.gc?.();
  const {heapUsed,arrayBuffers}=process.memoryUsage();
  return {heapUsed,arrayBuffers};
}
const before=processBytes(),start=performance.now();
const field=q.field(owners,q.epoch,options);
const prepMs=performance.now()-start,loaded=processBytes();
const tiles=owners.map(([x,z])=>geography(doc.theme,doc.seed,x,z,rules));
const a=new Vector3(),b=new Vector3(),tri=new Triangle();
function brute([x,y,z]){
  let best=Infinity;
  for(const tile of tiles){
    a.set(x-tile.x*size,y,z-tile.z*size);
    const p=tile.positions;
    for(let i=0;i<p.length;i+=9){
      tri.a.fromArray(p,i);tri.b.fromArray(p,i+3);tri.c.fromArray(p,i+6);
      best=Math.min(best,tri.closestPointToPoint(a,b).distanceTo(a));
    }
  }
  return best;
}
function p(x,z,i){return [x,terrain.sample(x,z).h+10+8*Math.sin(.011*i),z]}
const nearby=Array.from({length:4096},(_,i)=>p(75*Math.sin(i/390),150-340*i/4096,i));
let state=8127;
function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
const scattered=nearby.map((_,i)=>p(530*random()-165,530*random()-165,i));
const pct=(a,u)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*u)-1];
const rows=[];
for(const [name,points] of [['nearby',nearby],['scattered',scattered]]){
  const initial=field.stats();
  function pass(refine){
    const t=performance.now(),values=[];
    for(const p of points)values.push(field.sample(p,0,refine));
    return {us:1000*(performance.now()-t)/points.length,values};
  }
  const {us:cold,values}=pass(false);
  const first=field.stats();
  const reference=pass(true).values;
  let maxError=0,outside=0,checks=0,unbounded=0,missing=0;
  const widths=[];
  for(const [i,p] of points.entries()){
    const {lower,upper,status,sign}=values[i];
    // The last 120 positions of the first path reach the missing southern row.
    const covered=[p[0],p[2]].every(v=>v-40>=-size&&v+40<2*size);
    assert.equal(sign,'unknown');
    if(!covered){
      assert.equal(status,'UNKNOWN');assert.equal(reference[i].status,'UNKNOWN');
      assert.equal(lower,null);assert.equal(upper,null);
      missing++;
      continue;
    }
    assert.equal(status,'RESIDENT');
    const d=reference[i].lower;
    if(upper===null)unbounded++;else widths.push(upper-lower);
    if(d<lower-1e-8||upper!==null&&d>upper+1e-8)outside++;
    if(i%64===0){
      const exact=brute(p);
      maxError=Math.max(maxError,Math.abs(d-Math.min(40,exact)));
      assert.ok(lower<=exact+1e-8&&(upper===null||upper>=exact-1e-8));
      checks++;
    }
  }
  assert.equal(outside,0);assert.ok(maxError<1e-7);
  const precise=[],sparse=[];
  for(const refine of [true,false,false,true,false,true,true,false]){
    const {us}=pass(refine);
    (refine?precise:sparse).push(us);
  }
  const middle=x=>.5*(pct(x,.5)+pct(x,.75));
  rows.push({name,count:points.length,missing,firstHits:first.hits-initial.hits,firstMisses:first.misses-initial.misses,
    coldSampleUs:cold,preciseUs:precise,reusedSampleUs:sparse,medianPreciseUs:middle(precise),medianSampleUs:middle(sparse),
    boundsP95Metres:pct(widths,.95),unbounded,outside,independentFullScans:checks,maxError});
}
const output={scope:'One project, 9 explicit owners, static resident Float32 triangles only. Unsigned bounds for planning.',
  node:process.version,platform:process.platform,gc:!!global.gc,theme:doc.theme,seed:doc.seed,options,triangles:tiles.reduce((n,t)=>n+t.positions.length/9,0),
  before,loaded,prepMs,rows,final:field.stats()};
console.log(JSON.stringify(output,null,2));
