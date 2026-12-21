import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {brief,solve,compileSemantic} from '../src/semantic.js';
import {analyzeFiles} from '../src/scene-input.js';
import {verifySemantic} from '../src/semantic-study.js';
import {dirtyTiles,tileDigest} from '../src/incremental.js';
import {geometryRules} from '../src/project.js';
import {packet} from '../src/landscape.js';

test('negative phrases leave independent clauses and contradictory positive demands intact',()=>{
  for(const text of ['Without any towers, a river and forest','不要高塔，保留一条河流和树林']){
    const d=brief(text);
    assert.equal(d.objects.filter(o=>o.kind==='hall').length,0);
    assert(d.objects.some(o=>o.kind==='grove'));
    assert.equal(d.constraints[0].kind,'exclude');
  }
  assert.throws(()=>compileSemantic(brief('Two towers. No towers.')),/exclude/);
  const d=brief('Three towers west of the river, two-level branch caves');
  assert.equal(d.objects.filter(o=>o.kind==='hall').length,3);
  assert.equal(d.regions.length,2);
  assert.equal(d.theme,'snowmelt');
});

test('projected contact search is replayable and leaves the observation graph untouched',()=>{
  const d=analyzeFiles(['examples/district.glb']),original=structuredClone(d);
  const result=solve(d,{joint:true,timeoutMs:10000});
  assert.deepEqual(d,original);
  assert.deepEqual(result.doc,solve(d,{joint:true,timeoutMs:10000}).doc);
  assert.equal(result.optimization.initial.penalty,560);
  assert.equal(result.softPenalty,0);
  assert.equal(result.optimization.best.terms.length,14);
  assert.deepEqual(result.doc.relations,d.relations);
  assert.deepEqual(solve(result.doc).failures,[]);
  assert.deepEqual(verifySemantic(compileSemantic(result.doc).project).failures,[]);
  for(const o of d.objects)o.locked=true;
  const fixed=solve(d,{joint:true});
  assert.deepEqual(fixed.doc,d);
  assert(fixed.optimization.best.terms.every(t=>t.status==='fixed endpoints'));
  assert.throws(()=>solve(d,{joint:true,maxIterations:129}),/budget/);
  assert.throws(()=>solve(d,{joint:true,scope:['other']}),/scope/);
  assert.throws(()=>solve(d,{joint:true,timeoutMs:1e-12}),/timeout/);
});

test('local optimization respects scope, protects hard constraints and reports unknown observations',()=>{
  const d=brief('Three towers');
  const e=d.relations[0];
  d.relations.push({...e,strength:'soft',relation:'east',gap:4},
    {...e,strength:'soft',relation:'faces'});
  const r=solve(d,{joint:true,scope:['n1']});
  assert.deepEqual(r.doc.objects.slice(1),d.objects.slice(1));
  assert.deepEqual(r.failures,[]);
  assert.equal(r.warnings.length,1);
  assert.match(r.warnings[0],/unverified/);
  assert.equal(r.optimization.best.terms[1].error,null);
});

test('bed width invalidation covers both LODs, wet triangles and collision buffers',()=>{
  const a=JSON.parse(fs.readFileSync('examples/fusion/basin/project.json'));
  const b=structuredClone(a),bend=b.rules.plan.find(p=>p.id==='n7');
  bend.w=52;
  const dirty=dirtyTiles(a,b);
  let changed=0,clean=0;
  for(const far of [false,true])for(const x of [-8,-5,-1,0,1,4,8])for(const z of [-3,-2,-1,0,1,2]){
    const hash=p=>tileDigest(packet({...p,x,z,far,rules:geometryRules(p.rules)}));
    if(hash(a)!==hash(b)){assert(dirty.has(x+','+z));changed++}
    else if(!dirty.has(x+','+z))clean++;
  }
  assert(changed>=4&&clean>12);
  bend.x+=1;
  assert.equal(dirtyTiles(a,b),null);
});
