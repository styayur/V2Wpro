import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {compileSemantic,verifySemantic,createVerifier} from '../sdk.js';

const rows=[];
for(const kind of ['unique-height','alternating-width']){
  const {sources}=JSON.parse(readFileSync('examples/fusion/basin/project.json'));
  const doc=sources[0].graph, cache=createVerifier();
  const trials=[];
  for(let i=0;i<14;i++){
    if(kind==='unique-height')doc.objects[14].scale[1]=51+i;
    else doc.objects[6].scale[0]=i%2?31:52;
    const {project}=compileSemantic(doc),times={},reports={};
    for(const mode of i%2?['cold','warm']:['warm','cold']){
      const begin=performance.now();
      reports[mode]=(mode==='cold'?verifySemantic:cache.verify)(project);
      times[mode]=performance.now()-begin;
    }
    assert.deepEqual(reports.warm,reports.cold);
    if(i>=2)trials.push(times);
  }
  const quantile=(key,q)=>trials.map(x=>x[key]).sort((a,b)=>a-b)[Math.ceil(q*trials.length)-1];
  rows.push({kind,...cache.stats(),coldP50:quantile('cold',.5),warmP50:quantile('warm',.5),
    coldP95:quantile('cold',.95),warmP95:quantile('warm',.95),trials});
}
console.log(JSON.stringify({node:process.version,units:'ms',rows},null,2));
