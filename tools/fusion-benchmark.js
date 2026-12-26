import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {analyzeFiles} from '../src/scene-input.js';
import {searchSemantic} from '../src/semantic-study.js';
import {compileSemantic,solve} from '../src/semantic.js';
import {brief} from '../src/semantic.js';


const [out,split='dev']=process.argv.slice(2);
if(!out||!['dev','held','all'].includes(split)||fs.existsSync(out))throw Error('Provide a new path and dev, held or all');
const hash=b=>createHash('sha256').update(b).digest('hex');
const file='examples/fusion/benchmark.json';
const specs=JSON.parse(fs.readFileSync(file));
const rows=[];
for(const {id,input,accept,expect,split:group} of specs){
  if(split!=='all'&&split!==group)continue;
  const start=performance.now();
  const row={id,group,expected:accept,accepted:false,hashes:typeof input==='string'?[hash(input)]:input.map(f=>hash(fs.readFileSync(f)))};
  try{
    const d=typeof input==='string'?brief(input):analyzeFiles(input);
    const {best,history}=searchSemantic(d,3,{joint:process.argv.includes("--joint")});
    if(process.argv.includes('--joint'))row.optimization=history.map(h=>({best:h.optimization?.best,rejected:h.rejectedGeometry}));
    row.attempts=history.map(h=>h.failures);
    const count=k=>d.objects.filter(o=>o.kind===k).length;
    row.labels=Object.entries(expect).map(([key,target])=>{
      let value;
      if(key==='hall')value=count(key);
      else if(key==='channel')value=count('bend')>1;
      else if(key==='grove')value=count(key)>0;
      else if(key==='cuts')value=d.shots.length>1;
      else if(key==='galleries')value=d.regions.filter(r=>r.kind.endsWith('-gallery')).length;
      else value=d.relations.filter(e=>e.relation===key).length;
      return {key,target,value,match:value===target};
    });
    if(best){
      row.accepted=true;
      row.replayed=JSON.stringify(compileSemantic(JSON.parse(JSON.stringify(best.doc))).project)===JSON.stringify(best.project);
      const {failures,anchors,galleries,links,cave}=best.metrics;
      row.geometry=!failures.length&&anchors.every(a=>a.actual);
      row.topology=links.every(l=>l.count===l.pieces&&l.joints===l.count-1&&l.flight.clear)&&
        galleries.every(g=>g.corridor.clear&&!g.wall.clear)&&cave.clear;
      row.hard=best.doc.relations.filter(e=>e.strength==='hard').length;
      row.warnings=best.warnings;
      row.soft=best.doc.relations.filter(e=>e.strength==='soft').length;
      row.softPenalty=solve(best.doc).softPenalty;
      row.softUnverified=best.warnings.filter(w=>w.endsWith(' unverified')).length;
      row.softConflicts=best.warnings.filter(w=>w.endsWith(' conflict')).length;
    }
  }catch(e){row.error=e.message}
  row.ms=Math.round(performance.now()-start);row.maxRSSKiB=process.resourceUsage().maxRSS;
  console.log(id,row.accepted,row.error??'');
  rows.push(row);
}
const ratio=(list,test)=>[list.filter(test).length,list.length];
const yes=rows.filter(r=>r.expected===true),no=rows.filter(r=>r.expected===false),selected=rows.filter(r=>r.accepted);
const labels=rows.flatMap(r=>r.labels??[]);
const summary={falseAccept:ratio(no,r=>r.accepted),falseReject:ratio(yes,r=>!r.accepted),
  attributeAgreement:ratio(labels,l=>l.match),replay:ratio(selected,r=>r.replayed),
  meshChecks:ratio(selected,r=>r.geometry),routeChecks:ratio(selected,r=>r.topology),
  entityPrecision:'NOT_VERIFIED',entityRecall:'NOT_VERIFIED',physicalRelations:'NOT_VERIFIED',crossShotIdentity:'NOT_VERIFIED'};
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify({suite:hash(fs.readFileSync(file)),seed:8131,budget:3,node:process.version,summary,rows},null,2)+'\n',{flag:'wx'});
console.log(summary);
