import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planWorld,createWorkshop,restoreWorkshop,verifySemantic,compileSemantic} from '../sdk.js';

test('planning compares candidates and keeps a reproducible decision',()=>{
  const result=planWorld('two towers',{seed:8131,budget:2});
  assert.equal(result.candidates.length,2);
  assert.notEqual(result.selected,null);
  assert.equal(result.candidates[result.selected].failures.length,0);
  assert.equal(result.project.seed,8131);
});

test('flight repair is atomic, reversible and requires external write scope during replay',()=>{
  const {project}=compileSemantic(JSON.parse(readFileSync('examples/fusion/basin/semantic.json')));
  const doc=project.sources[0].graph;
  const [g]=verifySemantic(project).navigation.underground;
  const trace={from:g.end,to:g.blockedToward,hit:[g.end[0]-21,...g.end.slice(1)],impacts:1};
  const event={kind:'flight',target:g.id,trace,budget:2};
  const grants={writeIds:[g.id]},w=createWorkshop(doc,grants);
  assert.throws(()=>w.dispatch({...event,target:'n1'},0),/denied/);
  const changed=w.dispatch(event,0);
  assert(changed.project.rules.galleries[0].x0<project.rules.galleries[0].x0);
  assert.throws(()=>w.dispatch(event,0),/stale/);
  assert.deepEqual(w.dispatch({kind:'undo'},1).doc,doc);
  assert.deepEqual(w.dispatch({kind:'redo'},2).doc,changed.doc);
  const log=w.export();
  assert.throws(()=>restoreWorkshop(log,{}),/denied/);
  assert.deepEqual(restoreWorkshop(log,grants).snapshot(),w.snapshot());
  log.events[0].decision.selected=99;
  assert.throws(()=>restoreWorkshop(log,grants),/altered/);
});
