import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=process.argv[2]??'evidence/frontier';
const summarize=values=>{
  const x=[...values].sort((a,b)=>a-b),n=x.length;
  return {n,median:(x[(n-1)>>1]+x[n>>1])/2,p95:x[Math.ceil(.95*n)-1]};
};
const groups={};
for(const label of ['prior','new']){
  const observations=['','2'].map(run=>JSON.parse(fs.readFileSync(path.join(root,'editor-'+label+run+'.json'))));
  const rows=observations.flatMap(x=>x.rows);
  assert.equal(rows.length,24);
  assert.deepEqual(observations.flatMap(x=>x.errors),[]);
  assert.ok(rows.every(x=>!x.restarts&&x.local&&x.resident===81));
  groups[label]=Object.fromEntries(['totalMs','verifyMs','dispatchToIdleMs','postGc','peakBytes'].map(k=>[k,summarize(rows.map(x=>x[k]))]));
}
console.log(JSON.stringify({design:'ABBA, two browser sessions per version, 12 local edits each, forced cold fingerprint comparison after each edit',
  baseline:'ecaf48fe345df6ff258a4e9492bb9b301c014081',...groups},null,2));
