import fs from 'node:fs';
import {analyzeFiles} from './src/scene-input.js';
import {brief} from './src/semantic.js';
const [dest]=process.argv.slice(2);
const read=n=>JSON.parse(fs.readFileSync(n));
const specs=read('examples/fusion/benchmark.json');
const frozen=read(dest+'/frozen.json');
const graphs=frozen.rows.filter(r=>r.soft>0).map(r=>{
 const {input}=specs.find(s=>s.id===r.id);
 return {id:r.id,graph:typeof input==='string'?brief(input):analyzeFiles(input)};
});
fs.writeFileSync(dest+'/graphs.json',JSON.stringify(graphs),{flag:'wx'});
