// Same terrain and same speed at the disputed second low pass. Then use
// the native two-generation editor loop on the bundled coasts and, with
// identical thresholds, their next seeds on the opposite initial bank.
import assert from 'node:assert/strict';
import {makeAtlas,flyCourse,runCourse,evolveCourse} from '../sdk.js';
const round=x=>Number(x.toFixed(4));
const owner=runCourse(makeAtlas('highport',66107),6,'count');
const stage=owner.trials[5].atlas;
const first=owner.trials[2].witness.point[2];
const policy={wing:-71,lead:1.5,speed:55.9,drop:10,avoid:[first]};
const disputed=['count','progress','station','opposite'].map(mode=>{
  const t=mode==='opposite'?flyCourse(stage,'glide','station',{...policy,wing:71,avoid:[]}):
    flyCourse(stage,'glide',mode,mode==='station'?policy:undefined);
  const gate=t.terminal;
  return {mode,status:t.status,metres:round(t.flight.distance),gates:t.flight.passed,
    witnessZ:t.witness?round(t.witness.point[2]):null,finish:gate&&{
      metres:round(gate.distance),margin:round(gate.margin),through:gate.through,after:gate.after,
      hitAfterMetres:gate.hit}};
});
for(const row of disputed.slice(0,2)){
  assert.equal(row.status,'IMPACT');
  assert.equal(row.finish.through,'OPEN');
  assert.equal(row.finish.after,'IMPACT');
}
const rows=[];
const compact=t=>[t.origin,t.flight.pilot.wing,t.status,t.terminal?.after??null,round(t.flight.distance),
  round(t.exposure),round(t.meanBank),round(t.peakCurvature),t.flight.passed,round(t.flight.nearFraction)];
for(const [theme,base] of [['shipyard',8131],['strait',56791],['highport',66107]]){
  for(const seed of [base,base+1]){
    const {generations,donors,atlas}=evolveCourse(makeAtlas(theme,seed),2);
    const donor=donors.at(-1)?.atlas;
    const summary=generations.map(g=>{
      for(const [j,t] of g.child.entries())assert.deepEqual(g.trials[j].flight.pilot,t.flight.pilot);
      return {parent:g.trials.map(compact),child:g.child.map(compact),different:g.different,admitted:g.admitted,selected:g.selected};
    });
    rows.push({theme,seed,donor:donor&&[donor.theme,donor.seed],training:donors.map(compact),
      sourceStations:donors.at(-1)?.flight.pilot.avoid??[],generations:summary,cells:atlas.archive.length});
  }
}
console.log(JSON.stringify({disputed,sourceImpactZ:round(first),disputedSpeed:55.9,pairedSpeed:59.15,
  columns:['origin','wing','wholeChord','tenMetreRunout','metres','lowFraction','meanBank','peakCurvature','gates','nearFraction'],rows},null,2)
  .replace(/\[\n\s*("[\w-]+"(?:,\n\s*(?:"[\w-]+"|-?[\d.]+|null))+)\n\s*\]/g,
    (_,a)=>'['+a.replaceAll(/\n\s*/g,' ')+']'));
