// Usage: node tools/tidal-feedback.js path/to/installed/three.js path/to/flight.json [--stress]
// A trusted operator chooses the engine module, never the trace.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {studyTidalFlight} from '../sdk.js';

const [entry,input,variant]=process.argv.slice(2);
const {ChunkedWorldAdapter}=await import(pathToFileURL(path.resolve(entry)));
const data=fs.readFileSync(input);
if(data.byteLength>1500000)throw Error('Flight size');
const trace=JSON.parse(data);
const stress=variant==='--stress';
if(stress){
  if(trace.impacts?.length)throw Error('Stress perturbation requires an impact-free source');
  // Deliberate test perturbation, never a claim about player behaviour.
  trace.positions=trace.positions.map((p,i)=>({...p,x:p.x+45*Math.min(1,i/166),y:p.y+10*i/220}));
}
const report=studyTidalFlight(trace,ChunkedWorldAdapter,{revise:true});
console.log(JSON.stringify({input:createHash('sha256').update(data).digest('hex'),
  variant:stress?'synthetic lateral deviation':'flight',...report},null,2));
