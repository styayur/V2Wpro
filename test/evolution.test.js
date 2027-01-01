import test from 'node:test';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
import {makeAtlas,readAtlas,reviseAtlas,atlasIdentity,pilotTarget,flyCourse,evolveCourse,runCourse} from 'v2wpro';

test('replay paired transfers on both terrains, retaining the failure and independent policies',()=>{
  const a=makeAtlas('highport',66107);
  const report=evolveCourse(a,2),first=report.generations[0];
  const donor=report.donors.at(-1);
  assert(report.donors[0].flight.impacts);
  assert(donor.flight.pilot.avoid.includes(report.donors[0].flight.impactZ));
  assert.equal(donor.status,'FINISHED');assert.notEqual(donor.atlas.theme,a.theme);
  assert.equal(first.admitted,true);
  assert.equal(first.trials[0].status,'IMPACT');
  assert.equal(first.child[0].status,'IMPACT');
  assert(first.child[0].flight.distance>first.trials[0].flight.distance+100);
  assert(first.child[1].flight.pilot.avoid.includes(first.trials[0].witness.point[2]));
  const transfer=first.trials.find(t=>t.origin==='transfer');
  assert.deepEqual(transfer.flight.pilot,donor.flight.pilot);
  assert.equal(transfer.status,'FINISHED');assert(transfer.exposure>.18);
  assert.equal(transfer.flight.pilot.speed,first.trials[0].flight.pilot.speed);
  for(const g of report.generations)for(const [j,t] of g.child.entries()){
    assert.deepEqual(t.flight.pilot,g.trials[j].flight.pilot);
    if(g.admitted&&g.trials[j].status==='FINISHED'&&g.trials[j].exposure>=.18)
      assert(t.status==='FINISHED'&&t.exposure>=.18);
    assert.deepEqual(flyCourse(t.atlas,'glide','station',t.flight.pilot).flight,t.flight);
  }
  const overrun=report.generations[1].trials.find(t=>t.origin==='opposite');
  assert.equal(overrun.status,'FINISHED');
  assert.equal(overrun.terminal.after,'IMPACT');
  assert(!report.atlas.archive.some(f=>isDeepStrictEqual(f.pilot,overrun.flight.pilot)));
  const b=readAtlas(JSON.parse(JSON.stringify(report.atlas)));
  assert.notEqual(atlasIdentity(a),atlasIdentity(b));
  assert.equal(atlasIdentity(reviseAtlas(b,{kind:'undo'})),atlasIdentity(a));
  assert(b.archive.some(t=>t.pilot&&t.impacts));
  assert(b.archive.some(t=>t.pilot&&!t.impacts));
  const resume=evolveCourse(b,1);
  assert(b.archive.some(t=>isDeepStrictEqual(t.pilot,resume.generations[0].trials[0].flight.pilot)));
});
test('unknown or degenerate controllers cannot be imported from a donor history',()=>{
  const a=makeAtlas('strait',56791);
  const p={wing:48,speed:59.15,drop:10,lead:1.4,avoid:[-461]};
  const f=flyCourse(a,'glide','station',p).flight;
  assert(pilotTarget(a,-461,p)[0]<pilotTarget(a,-461,{...p,avoid:[]})[0]);
  for(const changes of [{wing:0},{speed:Infinity},{lead:0},{avoid:[-2000]},
    {avoid:[0,0,0,0,0]},{avoid:[NaN]},{drop:-2}]){
    const pilot={...p,...changes};
    assert.throws(()=>readAtlas({...a,archive:[{...f,pilot}]}),/pilot/);
    assert.throws(()=>flyCourse(a,'glide','station',pilot),/pilot/);
  }
  assert.throws(()=>evolveCourse(a,1,a),/identical/);
  assert.throws(()=>evolveCourse(a,0),/generations/);
  assert.throws(()=>flyCourse(a,'guide','station',p),/response/);
  assert.throws(()=>flyCourse(a,'glide','station'),/response/);
  const b=evolveCourse(a,1);
  assert.equal(b.generations[0].different,false);
  assert.equal(atlasIdentity(a),atlasIdentity(b.atlas));
});

test('the 9.31 m odometer difference is not a shift of the obstacle at the finish',()=>{
  const {atlas}=runCourse(makeAtlas('highport',66107),6,'count').trials[5];
  const [a,b]=['count','progress'].map(mode=>flyCourse(atlas,'glide',mode));
  assert(a.flight.distance-b.flight.distance>9);
  for(const t of [a,b]){
    assert.equal(t.status,'IMPACT');
    assert.equal(t.terminal.through,'OPEN');
    assert.equal(t.terminal.after,'IMPACT');
    assert(t.terminal.hit[0]>.54&&t.terminal.hit[1]<.56);
    assert(t.terminal.margin>.54&&t.terminal.margin<.55);
  }
  assert.deepEqual(a.terminal.hit,b.terminal.hit);
});
