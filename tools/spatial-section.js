import fs from 'node:fs';
import assert from 'node:assert/strict';
import {inspector} from '../src/survey.js';
import {spatialQuery} from '../src/spatial-query.js';
import {verifySemantic} from '../src/semantic-study.js';

const [file,out]=process.argv.slice(2);
const p=JSON.parse(fs.readFileSync(file)),a=inspector(p),q=spatialQuery(p);
const [upper,lower]=verifySemantic(p).galleries;
assert(upper.layer!==lower.layer);
const [x,y,z]=upper.end,width=51,height=31,spacing=2;
const origin=[x-50,y-30,z];
const field=new Float32Array(width*height);
const start=performance.now();
for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  field[j*width+i]=a.distance(origin[0]+spacing*i,origin[1]+spacing*j,z,40);
}
const buildMs=performance.now()-start;
const pairs=[];
let worst=0;
for(let j=1;j<height;j++)for(let i=1;i<width;i++){
  const k=j*width+i;
  const approx=(field[k]+field[k-1]+field[k-width]+field[k-width-1])/4;
  const measured=a.distance(origin[0]+spacing*i-1,origin[1]+spacing*j-1,z,40);
  worst=Math.max(worst,Math.abs(approx-measured));
  pairs.push([approx,measured]);
}
assert(worst<Math.SQRT2+.001);
const begin=performance.now(),samples=[];
for(let i=0;i<100;i++)samples.push(q.probe([x-i/2,y,z],0,q.epoch));
const queryMs=performance.now()-begin;
const previous=q.epoch;
const updated=q.occupy([{id:'gate',center:upper.end,radius:4,start:3,end:5}]);
assert.throws(()=>q.gallery(upper.id,3,previous),/Stale/);
const probes=[2,3,5].map(t=>q.gallery(upper.id,t,updated));
assert.deepEqual(probes.map(e=>e.clear),[true,false,true]);
assert(q.gallery(lower.id,3,updated).clear);
const wall=a.path([upper.end,upper.blockedToward]);
assert(!wall.clear);
const report={origin,width,height,spacing,bytes:field.byteLength,buildMs,probeCount:samples.length,queryMs,
  sign:'unknown',cap:40,wall,probes,compared:pairs.length,worst,mean:pairs.reduce((s,[x,y])=>s+Math.abs(x-y),0)/pairs.length};
console.log(report);
fs.writeFileSync(out,JSON.stringify({...report,samples,field:[...field],pairs},null,2));
