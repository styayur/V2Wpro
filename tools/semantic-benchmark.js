import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {analyzeFile} from '../src/scene-input.js';
import {searchSemantic} from '../src/semantic-study.js';
import {compileSemantic} from '../src/semantic.js';

const [root,out]=process.argv.slice(2);
const revision=execFileSync('git',['-C',path.resolve(root),'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const baseline=await import(pathToFileURL(path.resolve(root,'src/scene-input.js')));
const {iterate}=await import(pathToFileURL(path.resolve(root,'src/survey.js')));
const samples=[
  ['examples/toposemantics/acadia.mp4','development'],
  ['examples/meanders.jpg','development'],
  ['examples/district.glb','development'],
  ['examples/reference.mp4','development'],
  ...['harbor','valley','conflict','unknown'].map(k=>['examples/toposemantics/'+k+'.txt','development']),
  ['evidence/geogenesis/art/estuary-market.jpg','held out'],
  ['examples/toposemantics/unseen.txt','held out'],
  ['examples/toposemantics/impossible.txt','held out'],
  ['examples/canopy-source.mp4','held out']
];
const sha=x=>createHash('sha256').update(x).digest('hex');
const rows=[];
for(const [file,split] of samples){
  const row={file,split,sha256:sha(fs.readFileSync(file))};
  for(const old of [true,false]){
    const record=row[old?'baseline':'alpha']={};
    const start=performance.now();
    try{
      const graph=old?baseline.analyzeFile(file,8131):analyzeFile(file,8131,true);
      Object.assign(record,{nodes:(graph.objects??graph.nodes).length,shots:graph.shots.length,
        edges:(graph.relations??graph.edges).length,inliers:graph.measurements?.reduce((n,p)=>n+(p.inliers??0),0)});
      const {best,history}=old?iterate(graph,3):searchSemantic(graph,3);
      record.attempts=history.map(t=>t.failures??t.metrics?.failures);
      record.accepted=!!best;
      if(best){
        const m=best.metrics;
        Object.assign(record,{triangles:m.triangles,anchors:m.anchors.length,
          realized:m.anchors.filter(a=>a.actual).length,connectors:m.links?.length,
          caveMargin:m.cave?.margin,routeMargin:m.transit?.margin});
        if(!old)record.replay=sha(JSON.stringify(best.project))===sha(JSON.stringify(compileSemantic(best.doc).project));
      }
    }catch(e){record.accepted=false;record.error=e.message}
    record.ms=Math.round(performance.now()-start);
  }
  rows.push(row);
  console.log(file,row.baseline.accepted,row.alpha.accepted,row.alpha.error??row.alpha.attempts);
  fs.writeFileSync(out,JSON.stringify({baseline:revision,seed:8131,budget:3,
    node:process.version,rows},null,2)+'\n');
}
