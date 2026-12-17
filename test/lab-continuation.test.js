import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cases, comparison, holdout, sweep, inspectWorld } from "../lab/experiment.js";
import { generateWorld } from "../lab/worlds/index.js";
import { turnEnvelope, sweptRadius } from "../lab/core/envelope.js";
import { layoutKey, topologyKey } from "../lab/core/topology.js";
import { validateSkeleton } from "../lab/core/skeleton.js";
import { pointAtDistance } from "../lab/core/curve.js";
import { metres } from "../lab/core/vec.js";
import { DescriptorArchive } from "../lab/core/archive.js";
import { compileLabPackage } from "../lab/export/package.js";

test("equal degree multisets need not have isomorphic entry graphs",()=>{
  const graph=pairs=>({nodes:Array(6).fill({}),edges:pairs.map(([a,b])=>({a,b}))});
  const a=graph([[0,1],[1,2],[1,3],[2,4],[3,5]]);
  const b=graph([[0,1],[1,2],[1,3],[2,4],[4,5]]);
  const relabeled=graph([[1,5],[3,1],[1,0],[4,3],[5,2]]);
  assert.notEqual(topologyKey(a),topologyKey(b));
  assert.equal(topologyKey(a),topologyKey(relabeled));
  const s=generateWorld(16838).skeleton, moved=structuredClone(s);
  moved.edges[0].points[1][0]+=1;
  assert.equal(topologyKey(s),topologyKey(moved));
  assert.notEqual(layoutKey(s),layoutKey(moved));
});

test("validate junctions from incidence even if cached degree is stale",()=>{
  const s=generateWorld(16838).skeleton;
  const n=s.nodes.findIndex(n=>n.degree>=3);
  const edge=s.edges.find(e=>e.a===n || e.b===n);
  s.nodes[n].degree=2;
  edge.points.at(edge.a===n?1:-2)[1]+=3;
  assert(validateSkeleton(s).violations.some(v=>v.code==="junction"));
});
test("motion screens depend on speed, bank, coordination and actual chord interval",()=>{
  assert(turnEnvelope(102).radiusM>turnEnvelope(66).radiusM);
  assert(turnEnvelope(102,{coordinated:false}).radiusM===Infinity);
  assert(turnEnvelope(102,{yaw:1,bank:0}).radiusM>turnEnvelope(102).radiusM);
  assert(sweptRadius(undefined,1/30,560)>sweptRadius());
  assert.throws(()=>metres(NaN));
  assert.deepEqual(pointAtDistance([[0,0,0],[0,2,0]],1),[0,1,0]);
});
test("holdout isolation and reproducible, bounded graph construction",()=>{
  assert.equal(new Set([...comparison(100),...holdout]).size,110);
  const prints=new Set();
  for(const [,method] of cases.slice(0,5)) {
    const make=()=>generateWorld(8919,{method}).skeleton;
    const a=make();
    assert(validateSkeleton(a).ok);
    assert.deepEqual(a,make());
    assert(a.edges.length<=a.params.targetEdges);
    prints.add(layoutKey(a));
  }
  assert.equal(prints.size,5);
  for(const seed of [-1,NaN,2**32]) assert.throws(()=>generateWorld(seed));
  assert.throws(()=>generateWorld(1,{params:{targetEdges:1000}}));
});

test("failed screens and unmeasured samples cannot enter the sweep archive",async()=>{
  const archive=new DescriptorArchive();
  for (const entry of [{passes:false},{measured:{ok:false}},{measured:{ok:true,hostProblems:["oversize"]}}])
    assert(!archive.add(entry).inserted);
  const r=await sweep({theme:"silk-expanse",method:"grammar",seeds:[1000,16838,16838],measure:false});
  assert.equal(r.summary.archiveCells,0);
  assert.equal(r.rows[2].duplicateOf,16838);
  assert.deepEqual(r.rows[0].reasons,["no-branch"]);
  assert.equal(r.rows[1].motion,null);
});

test("distinct flight spaces round-trip through the shipping hybrid reader",async()=>{
  const temp=await mkdtemp(join(tmpdir(),"lab-worlds-"));
  try {
    for(const [theme,method] of cases.slice(-2)) {
      const world=generateWorld(16838,{theme,method});
      const row=await inspectWorld(world,join(temp,theme));
      assert(row.eligible,JSON.stringify(row.measured.problems));
      assert.equal(row.motion,null);
      assert(row.descriptor.clearance.minClearanceM>3.2);
      assert(world.solids.some(x=>x.id.startsWith(theme==="luminous-subterra"?"basalt-":"mesa-")));
      assert.notEqual(row.assets.mesh,row.assets.collision);
    }
  } finally { await rm(temp,{recursive:true,force:true}); }
});

test("portable asset fixtures detect drift in GLB bytes and JSON gates",async()=>{
  const data=JSON.parse(await readFile(new URL("../lab/experiments/fingerprints.json",import.meta.url),"utf8"));
  for(const {seed,theme,method,assets} of data) {
    const pkg=await compileLabPackage(generateWorld(seed,{theme,method}));
    assert.deepEqual(Object.fromEntries(pkg.assets.map(a=>[a.role,a.sha256])),assets,theme+" / "+method);
  }
});
