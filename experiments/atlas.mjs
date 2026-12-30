// A bounded comparison using the public SDK. Run with node experiments/atlas.mjs.
// Keep a summary alongside the source so the complete trajectories remain
// reproducible without shipping copies of the same generated buffers.
import assert from 'node:assert/strict';
import {makeAtlas,readAtlas,atlasIdentity,atlasTile,reviseAtlas,planPassage,crossingForecast,runCourse,flyCourse} from '../sdk.js';

const records=[];
for(const [theme,seed] of [['shipyard',8131],['strait',56791],['highport',66107]]){
  let a=makeAtlas(theme,seed);
  const control=runCourse(a,12,'count');
  const {trials,atlas}=runCourse(a,12);
  const low=cases=>cases.filter(t=>t.flight.strategy==='glide').map(t=>[t.status,Number(t.flight.distance.toFixed(2))]);
  const crossing=crossingForecast(a);
  const plan=planPassage(a,crossing);
  const controls=planPassage(a,[{...crossing[0],through:1}]);
  const longest=trials.filter(t=>t.status!=='UNKNOWN').sort((p,q)=>q.flight.distance-p.flight.distance)[0];
  const impact=trials.find(t=>t.status==='IMPACT');
  if(impact){
    const repeat=flyCourse(readAtlas(JSON.parse(JSON.stringify(impact.atlas))),impact.flight.strategy);
    assert.deepEqual(repeat.witness,impact.witness);
  }
  const x=44123561,z=-45123603;
  a=reviseAtlas(atlas,{kind:'style',x,z,age:.72,verticality:1.32,fractures:.65,radius:5});
  const first=atlasTile(a,x,z);
  for(let i=0;i<270;i++)a=reviseAtlas(a,{kind:'visit',x:-i,z:i,tick:i*120});
  const restored=readAtlas(JSON.parse(JSON.stringify(a)));
  assert.equal(atlasIdentity(restored),atlasIdentity(a));
  assert.deepEqual(atlasTile(restored,x,z),first);
  records.push({theme,seed,
    lowPass:{count:low(control.trials),progress:low(trials)},
    passage:{now:plan.trials[0],choice:plan.choice,incomplete:controls.status},
    singleLongest:{strategy:longest.flight.strategy,status:longest.status,passed:longest.flight.passed},
    retained:atlas.archive.map(d=>[d.strategy,d.impacts,d.passed]),
    rounds:trials.map(({controls,status,reason,flight:f})=>({
      strategy:f.strategy,reason,status,wing:controls.wing,lead:controls.lead,
      metres:Number(f.distance.toFixed(2)),gates:f.passed})),
    firstContact:impact?.witness??null,
    return:{x,z,triangles:first.positions.length/9,visits:restored.visits.length,bytes:Buffer.byteLength(JSON.stringify(restored))}});
}
console.log(JSON.stringify({method:'scripted pilots, 12 Hz chords, full near triangles',records},null,2));
