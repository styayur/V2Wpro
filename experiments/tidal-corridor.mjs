import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {crossingPath} from '../stream/flight.js';
import {tidalSpawn,tidalRoute,tidalVersion} from '../stream/tidal.js';
import {studyTidalFlight} from '../sdk.js';
const {ChunkedWorldAdapter}=await import(pathToFileURL(path.resolve(process.argv[2])));
const rows=[];
for(const theme of ['snowmelt','estuary']){
  for(const seed of [0,8131,8207,334458,4294967295]){
    const {position}=tidalSpawn(theme,seed);
    const route=tidalRoute(theme,seed);
    const center=crossingPath(theme,seed);
    for(const speed of [66,132]){
      const ticks=Math.ceil((position.z-route.at(-1).position.z+36)*120/speed);
      const positions=Array.from({length:ticks+1},(_,i)=>{
        const z=position.z-speed*i/120;
        const [x,y]=center(z);
        return {x,y:y+8,z};
      });
      const start=performance.now();
      const result=studyTidalFlight({format:'v2w-tidal-flight/1',world:tidalVersion,theme,seed,
        hz:120,engine:'jielliuq/0.10.0-dev.1',generator:'v2w-stream/0.13.0-dev.1',positions},
        ChunkedWorldAdapter,{revise:true});
      rows.push({theme,seed,speed,ticks,elapsedMs:performance.now()-start,trials:result.trials});
    }
  }
}
console.log(JSON.stringify({scope:'synthetic centreline swept sphere, no controls, 12 arches and 3 moving decks per case',
  node:process.version,rows},null,2));
