import Ajv from 'ajv';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {migrate,toScene,brief,solve,compileSemantic,validateSemantic} from '../src/semantic.js';
import {revise,verifySemantic,searchSemantic} from '../src/semantic-study.js';
import {geoRules} from '../stream/geography.js';
import {film,inspectFrame} from '../src/observations.js';
import {frameSize} from '../src/vision.js';
import {readProject,libraryKey} from '../src/project.js';

test('all three source graphs retain node, edge, shot, evidence and intent fields',()=>{
  for(const id of ['meanders','district','reference']){
    const old=JSON.parse(readFileSync('examples/cases/'+id+'/scene.json'));
    const doc=migrate(old);
    const valid=new Ajv().compile(JSON.parse(readFileSync('schema/semantic-1.json')));
    assert(valid(doc),JSON.stringify(valid.errors));
    assert(!valid({...doc,seed:-1}));
    assert.deepEqual(toScene(doc),old);
    assert.deepEqual(migrate(doc),doc);
    assert.deepEqual(readProject(JSON.parse(readFileSync('examples/cases/'+id+'/project.json'))).sources[0].graph,old);
  }
  assert.match(libraryKey,/toposemantics/);
});

test('one change to the bank relation moves the same tower across the physical river',()=>{
  const a=brief('河流东岸一座塔');
  const edge=a.relations.find(e=>e.relation==='east');
  edge.gap=210;
  const b=structuredClone(a);
  b.relations.find(e=>e.relation==='east').relation='west';
  const run=d=>{
    const {project}=compileSemantic(d);
    const m=verifySemantic(project);
    assert.deepEqual(m.failures,[]);
    const tower=m.bindings.find(n=>n.id===edge.from);
    assert(tower.vertices>0);
    return tower;
  };
  const right=run(a),left=run(b);
  assert(right.minX>300&&left.maxX<0);
  const locked=revise(b,edge.from,{locked:true});
  assert.deepEqual(solve(locked).doc.objects.find(o=>o.id===edge.from).position,
    locked.objects.find(o=>o.id===edge.from).position);
  assert(solve(revise(locked,edge.to,{locked:true})).failures.length);
  assert.deepEqual(revise(a,edge.from,{material:'copper'}).objects[0],a.objects[0]);
});

test('explicit contradictions, constraints and budgets fail closed',()=>{
  assert.throws(()=>brief('无法确定对象和尺度'),/Unknown/);
  assert.throws(()=>compileSemantic(brief('河流西岸三座塔，禁止塔')),/exclude/);
  assert.throws(()=>compileSemantic(brief('河流西岸三座塔，限高20')),/height/);
  const d=brief('河流东岸两座塔，连接道路');
  assert.throws(()=>searchSemantic(d,9),/Budget/);
  const {project}=compileSemantic(d);
  assert.throws(()=>readProject({...project,generator:'v2w-geography/1@0.9.1'}));
  const {plan,paths}=project.rules;
  assert.throws(()=>geoRules(d.theme,{plan,paths:[...paths,...paths]}),/path/);
  const e=d.relations.at(-1);
  e.relation='occludes';
  assert.throws(()=>validateSemantic(d),/unimplemented/);
  e.strength='soft';
  assert(solve(d).warnings.some(x=>x.includes('unverified')));
  d.constraints.push({kind:'clearance',strength:'hard',target:e.from,value:45});
  assert(verifySemantic(compileSemantic(d).project).failures.some(s=>s.startsWith('clearance')));
});

test('the failed arterial candidate stays in the search and both new decks have actual mesh segments',()=>{
  const q=searchSemantic(brief('河流东岸园区内三座塔，连接道路'),2);
  assert(q.history[0].failures.includes('n5 arterial'));
  assert.equal(q.best.index,1);
  assert.equal(q.best.metrics.links.length,2);
  for(const l of q.best.metrics.links)assert(l.count>1&&l.count===l.pieces&&l.flight.clear);
  assert.deepEqual(q.best.project,compileSemantic(q.best.doc).project);
});

test('blank and unordered frames cannot establish motion or cuts',()=>{
  const frame=inspectFrame(new Uint8Array(3*frameSize[0]*frameSize[1]),0);
  assert.throws(()=>film(Array(4).fill(frame),{},8131),/Frame order/);
  assert.throws(()=>film([0,1,2,3].map(time=>({...frame,time})),{},8131),/Insufficient/);
});

test('two natural side galleries remove walls at the joint and retain end caps on both levels',()=>{
  const d=brief('河流西岸密林，雪融峡谷，峭壁与双层支洞');
  const {project}=compileSemantic(d);
  assert.equal(project.rules.galleries.length,2);
  const m=verifySemantic(project);
  assert.deepEqual(m.failures,[]);
  for(const g of m.galleries){
    assert(g.corridor.clear&&g.corridor.metres>200&&g.corridor.margin>0);
    assert(!g.wall.clear);
  }
  const q=structuredClone(project);
  q.generator='v2w-geography/1@0.9.1';
  assert.throws(()=>readProject(q));
  d.regions[0].min[0]=-10000;
  assert.throws(()=>compileSemantic(d),/gallery/);
});
