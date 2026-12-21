import fs from 'node:fs';
import {searchSemantic} from './src/semantic-study.js';
import {solve} from './src/semantic.js';
import assert from 'node:assert/strict';
const [dest,out]=process.argv.slice(2);
const read=n=>JSON.parse(fs.readFileSync(n));
const rows=[];
for(const {id,graph} of read(dest+'/graphs.json')){
 const {best}=searchSemantic(graph,3,{joint:true});
 assert(best&&!best.metrics.failures.length);
 const soft=d=>d.relations.filter(r=>r.strength==='soft');
 assert.deepEqual(soft(graph),soft(best.doc));
 const base=read(dest+'/frozen.json').rows.find(x=>x.id===id);
 assert.equal(soft(graph).length,base.soft);
 const cost=solve(best.doc).softPenalty;
 rows.push({id,soft:base.soft,prior:base.softPenalty,cost,unknown:best.warnings.filter(w=>w.endsWith(' unverified')).length,
 conflicts:best.warnings.filter(w=>w.endsWith(' conflict')).length});
}
const sum=k=>rows.reduce((s,r)=>s+r[k],0);
const summary=Object.fromEntries(['soft','prior','cost','unknown','conflicts'].map(k=>[k,sum(k)]));
assert.deepEqual(summary,{soft:28,prior:1014,cost:310,unknown:10,conflicts:0});
console.log(summary);
fs.writeFileSync(out,JSON.stringify({rows,summary},null,2)+'\n',{flag:'wx'});
