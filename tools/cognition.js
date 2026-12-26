import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {brief,compileSemantic} from '../src/semantic.js';
import {analyzeFiles} from '../src/scene-input.js';
import {fuse} from '../src/fusion.js';
import {searchSemantic} from '../src/semantic-study.js';
import {quality} from '../src/quality.js';

const hash=b=>createHash('sha256').update(b).digest('hex');
const old=JSON.parse(readFileSync('examples/fusion/benchmark.json'));
const held=JSON.parse(readFileSync('examples/spatial/holdout.json'));
const out=process.argv[2];
assert(out&&!existsSync(out));
const seen=new Set(old.flatMap(s=>typeof s.input==='string'?[hash(s.input)]:s.input.map(f=>hash(readFileSync(f)))));
for(const s of held){
  assert.equal(hash(s.input?readFileSync(s.input):s.text),s.sha256);
  assert(!seen.has(s.sha256));seen.add(s.sha256);
}
const rows=[];
for(const s of [...old,...held]){
  const begin=performance.now(),row={id:s.id,group:s.split,expected:s.accept};
  let doc,project;
  try{
    if(!s.sha256)doc=typeof s.input==='string'?brief(s.input):analyzeFiles(s.input);
    else{
      const image=s.input?analyzeFiles([s.input]):null;
      if(image){
        row.presence=Object.entries(s.present).map(([key,truth])=>{
          const objects=image.objects.filter(n=>n.kind===(key==='channel'?'bend':key));
          return {key,truth,predicted:objects.length>0,heuristic:objects.length?Math.max(...objects.map(o=>o.confidence)):null};
        });
      }
      doc=s.text?(image?fuse([image,brief(s.text)]):brief(s.text)):image;
    }
    const study=searchSemantic(doc,3,{joint:true});
    project=study.best?.project;
    row.rejections=study.history.map(h=>h.failures);
  }catch(e){row.error=e.message}
  if(s.present&&!row.presence)row.presence=Object.entries(s.present).map(([key,truth])=>({key,truth,predicted:false,heuristic:null}));
  row.accepted=!!project;
  row.reason=s.reason?JSON.stringify([row.error,row.rejections]).includes(s.reason):null;
  row.quality=quality(s,doc,project);
  if(project)row.replayed=JSON.stringify(compileSemantic(structuredClone(project.sources[0].graph)).project)===JSON.stringify(project);
  row.ms=performance.now()-begin;row.maxRSSKiB=process.resourceUsage().maxRSS;
  rows.push(row);
}
const ratio=(a,test)=>[a.filter(test).length,a.length];
const groups={};
for(const group of new Set(rows.map(r=>r.group))){
  const set=rows.filter(r=>r.group===group);
  const y=set.filter(r=>r.expected===true),n=set.filter(r=>r.expected===false),a=set.filter(r=>r.accepted);
  const labels=set.flatMap(r=>r.quality.labels),presence=set.flatMap(r=>r.presence??[]);
  const edges=a.flatMap(r=>r.quality.edges),anchors=a.flatMap(r=>r.quality.anchors);
  groups[group]={cases:set.length,falseReject:ratio(y,r=>!r.accepted),falseAccept:ratio(n,r=>r.accepted),
    decision:ratio([...y,...n],r=>r.expected===r.accepted),labelAgreement:ratio(labels,l=>l.match),
    precision:ratio(presence.filter(p=>p.predicted),p=>p.truth),recall:ratio(presence.filter(p=>p.truth),p=>p.predicted),
    anchors:ratio(anchors,o=>o.bound),edges:ratio(edges.filter(e=>e.pass!==null),e=>e.pass),
    unknownEdges:edges.filter(e=>e.pass===null).length,replay:ratio(a,r=>r.replayed),sourceReferences:ratio(a,r=>r.quality.sources)};
}
console.log(groups);
writeFileSync(out,JSON.stringify({node:process.version,version:2,groups,rows},null,2)+'\n',{flag:'wx'});
