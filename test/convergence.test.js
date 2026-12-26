import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readProject} from '../src/project.js';
import {compileSemantic} from '../src/semantic.js';
import {diagnoseLeg,acceptLeg} from '../src/motion-feedback.js';
import {verifySemantic} from '../src/semantic-study.js';

const graph=JSON.parse(readFileSync('examples/fusion/basin/semantic.json'));
test('old projects keep their producing identities, incompatible producers fail',()=>{
  const p=compileSemantic(graph).project;
  for(const prior of ['0.10.0-alpha.2','0.10.0-alpha.3']){
    const old={...p,generator:'v2w-geography/1@'+prior};
    assert.deepEqual(readProject(old),old);
  }
  assert.throws(()=>readProject({...p,generator:'v2w-geography/1@0.11.0'}));
});
test('end-wall flight replay enforces scope, geometry and the complete transaction',()=>{
  const before=compileSemantic(graph).project;
  const subject=before.sources[0].graph;
  const [g]=verifySemantic(before).navigation.underground;
  const trace={from:g.end,to:g.blockedToward,hit:[g.end[0]-21,...g.end.slice(1)],impacts:1};
  const options={scope:[g.id],budget:2};
  assert.throws(()=>diagnoseLeg(subject,trace,{...options,scope:['n2']}),/unauthorized/);
  assert.throws(()=>diagnoseLeg(subject,{...trace,hit:g.end},options),/Uncorroborated/);
  assert.throws(()=>diagnoseLeg(subject,{...trace,impacts:0},options));
  const tx=diagnoseLeg(subject,trace,options);
  const after=acceptLeg(subject,tx);
  assert(tx.selected!==null);
  assert(after.rules.galleries[0].x0<before.rules.galleries[0].x0);
  assert.deepEqual(after.rules.galleries[1],before.rules.galleries[1]);
  assert.deepEqual(verifySemantic(after).failures,[]);
  tx.doc.regions[1].min[0]--;
  assert.throws(()=>acceptLeg(subject,tx),/altered/);
});
