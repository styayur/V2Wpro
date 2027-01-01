// Run from the checkout with the unpacked verification/tidal directory from
// the v0.13.0 evidence ZIP, plus the path to Jielliuq 0.10.0 dist/three.js.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {repairTidalFlights} from '../stream/repair.js';
const [dir,modulePath]=process.argv.slice(2);
const {ChunkedWorldAdapter}=await import(pathToFileURL(modulePath));
const records=[];
for(const theme of ['snowmelt','estuary']){
  const t=JSON.parse(readFileSync(join(dir,theme+'-original-flight.json')));
  for(const [steering,margin] of [[0,.02],[0,.12],[0,.5],[1,.12]]){
    const r=repairTidalFlights([t],ChunkedWorldAdapter,{steering,margin});
    assert.equal(r.status,steering?'GUIDANCE':'REPAIRED');
    assert.equal(r.checked,t.positions.length-1+t.attempts.length);
    assert.equal(r.repair.edits.length,1);
    assert.equal(r.tube.margin,margin);
    records.push({theme,steering,margin,result:r});
  }
  if(theme==='snowmelt'){
    // The second track is synthetic. It approaches the opposite rib from
    // the original spawn at the recorded altitude and uses a shield stop.
    const pos=j=>({x:t.positions[0].x-54*Math.min(1,j/609),y:t.positions[Math.min(588,j)].y,z:180-j*.545});
    const other={...t,positions:Array.from({length:616},(_,j)=>pos(Math.min(614,j))),impacts:[615],
      attempts:[{tick:615,target:pos(615),envelope:'shield'}],events:[]};
    const result=repairTidalFlights([t,other],ChunkedWorldAdapter);
    assert.equal(result.status,'REPAIRED');
    assert.equal(result.repair.edits.length,2);
    records.push({theme,secondTrace:'synthetic port approach',result});
  }
}
console.log(JSON.stringify(records,null,2));
