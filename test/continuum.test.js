import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Vector3 } from "three";
import { makeContinuumWorld, compileContinuumWorld } from "../src/continuum-world.js";
import { validate } from "../src/validate.js";
import { exportExchange } from "../src/exchange.js";
import { createKineticIndex, inspectKineticWorld } from "../src/motion-analysis.js";

const capabilities=JSON.parse(readFileSync("contracts/jielliuq-surface-flow.json","utf8"));
const dispose=compiled=>compiled.surfaces.forEach(surface=>{
  surface.render.dispose();
  surface.collision.dispose();
});

test("the shipped Continuum recipe, geometry and capability manifest reproduce exactly",()=>{
  const manifest=JSON.parse(readFileSync("examples/continuum.manifest.json","utf8"));
  const recipe=readFileSync("examples/continuum.json");
  const bytes=readFileSync("examples/continuum.glb");
  const hash=value=>createHash("sha256").update(value).digest("hex");
  assert.deepEqual(manifest.capabilities,capabilities);
  assert.deepEqual(manifest.assets.worldir,{sha256:hash(recipe),bytes:recipe.length});
  assert.deepEqual(manifest.assets.glb,{sha256:hash(bytes),bytes:bytes.length});
  assert.deepEqual(JSON.parse(recipe),makeContinuumWorld(manifest.seed,capabilities));
  assert.deepEqual(Buffer.from(exportExchange(JSON.parse(recipe))),bytes);
});

test("Continuum exports reproducibly with six authored landmarks and a digest-bound capability envelope",()=>{
  const world=makeContinuumWorld(334458,capabilities);
  validate(world);
  const bytes=exportExchange(world);
  assert.deepEqual(exportExchange(world),bytes);
  assert.notDeepEqual(exportExchange(makeContinuumWorld(260604,capabilities)),bytes);
  const view=new DataView(bytes.buffer);
  const json=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+view.getUint32(12,true))));
  assert.equal(json.scenes[0].extras.worldCatalog.id,"continuum");
  const topology=json.scenes[0].extras.motionTopology;
  assert.equal(topology.landmarks.length,6);
  assert.equal(topology.capabilities.source,capabilities.source);
  assert.equal(topology.profile.hullRadius,capabilities.bodyRadius);
  assert.ok(json.nodes.some(node=>node.extras.collisionOnly));
  assert.ok(json.nodes.every(node=>node.extras.license==="MIT" || !node.mesh));
});

test("shared sockets join continuous frames and the reference route leaves room for the swept hull",()=>{
  const compiled=compileContinuumWorld(makeContinuumWorld(334458,capabilities));
  try {
    for (const [from,to] of compiled.connections) {
      const first=compiled.sockets.find(socket=>socket.id===from);
      const second=compiled.sockets.find(socket=>socket.id===to);
      assert.ok(new Vector3(...first.center).distanceTo(new Vector3(...second.center))<1e-5);
      assert.ok(new Vector3(...first.forward).dot(new Vector3(...second.forward))>0.99999);
      assert.ok(new Vector3(...first.up).dot(new Vector3(...second.up))>0.99999);
    }
    const index=createKineticIndex(compiled);
    const report=inspectKineticWorld(compiled,index);
    for (const edge of report.edges) {
      assert.ok(edge.minimumClearance>capabilities.bodyRadius+0.16,JSON.stringify({
        edge:edge.id,clearance:edge.minimumClearance,reasons:edge.reasons}));
      assert.ok(edge.minimumSpeed>=capabilities.surfaceFlow.minimumSpeedMps,edge.id);
    }
    const start=[0,54,-400];
    assert.ok(index.clearChord(start,[0,54,-370],capabilities.bodyRadius));
  } finally {dispose(compiled);}
});

test("bounded recipes reject unsupported geometry, capabilities and out-of-range architecture",()=>{
  for (const key of ["ribbonRadius","helixRadius","bowlDepth","branchSpread"])
    assert.throws(()=>makeContinuumWorld(334458,capabilities,{[key]:1e9}),/Invalid Continuum/);
  assert.throws(()=>makeContinuumWorld(-1,capabilities),/Invalid Continuum seed/);
  for (const change of [{fixedHz:60},{geometry:"dynamic"},{source:"not-a-digest"}])
    assert.throws(()=>makeContinuumWorld(334458,{...capabilities,...change}),/capability identity/);
  const world=makeContinuumWorld(334458,capabilities);
  world.extensions.continuumRecipe.unboundedCopies=1e9;
  assert.throws(()=>validate(world),/Unknown Continuum/);
});
