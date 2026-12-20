import fs from 'node:fs';
import path from 'node:path';
import {analyzeFile} from '../src/scene-input.js';
import {iterate} from '../src/survey.js';
import {writeNew} from '../src/media.js';

const [file,dir,n='4',seed='8131']=process.argv.slice(2);
if(!file||!dir)throw Error('node tools/geogenesis.js INPUT OUTPUT_DIR [attempts] [seed]');
fs.mkdirSync(dir,{recursive:true});
const emit=(name,value)=>writeNew(path.join(dir,name+'.json'),value);
try{
  const graph=analyzeFile(file,Number(seed));
  emit('scene',graph);
  const {best,history}=iterate(graph,Number(n));
  emit('attempts',history);
  if(!best)throw Error('No compliant candidate');
  emit('project',best.project);
  emit('selection',{k:best.k,metrics:best.metrics});
  console.log(graph.theme,graph.nodes.length,'nodes',history.map(t=>[t.metrics?.score,t.metrics?.failures??t.failures]),'selected',best.k);
}catch(e){
  if(!fs.existsSync(path.join(dir,'failure.json')))emit('failure',{message:e.message});
  throw e;
}
