import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { exportHybridPackage,validateHybridManifest,verifyHybridPackage } from "../src/hybrid-world.js";
import { inspectPackedGlb } from "../src/assets.js";

const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
async function fixture(t) {
  const root=await mkdtemp(path.join(os.tmpdir(),"v2w-hybrid-"));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const dir=path.join(root,"district");
  const report=await exportHybridPackage(11,dir);
  const manifest=JSON.parse(await readFile(path.join(dir,"manifest.json")));
  return {dir,report,manifest};
}

test("the published seed 11 package reproduces from the checked-in recipe",async ()=>{
  const dir=fileURLToPath(new URL("../examples/vertical-core/",import.meta.url));
  const actual=await verifyHybridPackage(dir,{reproduce:true});
  assert.equal(actual.provenance,"reproduced-local-recipe");
  assert.equal(actual.triangles.mesh,31316);
  assert.equal(actual.triangles.collision,9772);
  assert.equal(actual.observedBinding.collisionSha256,"1c60c0d1ce740ff3fad4836c3dfff8e76abd94ffbd6e4a2359a99d635342d3b5");
  assert.equal(actual.observedBinding.motionSha256,"e6de370b3432bafeab3f15c8b22fdc09002211f10c4122e3b23eadfd166398c7");
  const manifest=JSON.parse(await readFile(path.join(dir,"manifest.json")));
  const skin=manifest.assets.find(a=>a.role==="mesh");
  const glb=inspectPackedGlb(await readFile(path.join(dir,skin.uri))).document;
  assert.equal(glb.images.length,4);
  assert.ok(glb.images.every(image=>image.mimeType==="image/png" && Number.isInteger(image.bufferView)));
  for(const mesh of glb.meshes) for(const primitive of mesh.primitives) {
    if(glb.materials[primitive.material].pbrMetallicRoughness.baseColorTexture)
      assert.equal(glb.accessors[primitive.attributes.TEXCOORD_0].type,"VEC2");
  }
});

test("reproduces original district resources and observed bindings independently of the skyline",async t=>{
  const {dir,report,manifest}=await fixture(t);
  assert.equal(report.surfaceCount,72);
  assert.equal(report.routeCount,5);
  const replay=await verifyHybridPackage(dir,{reproduce:true});
  assert.equal(replay.provenance,"reproduced-local-recipe");
  const skyline=manifest.assets.find(a=>a.role==="splat");
  await unlink(path.join(dir,skyline.uri));
  const mesh=await verifyHybridPackage(dir,{includeSplats:false,reproduce:true});
  assert.deepEqual(mesh.observedBinding,replay.observedBinding);
  assert.deepEqual(mesh.omitted,["skyline"]);
  await assert.rejects(verifyHybridPackage(dir),/ENOENT/);
  await assert.rejects(exportHybridPackage(12,dir),/already exists/);
});

test("rejects invalid references, transforms, graph cycles, bounds and role confusion",async t=>{
  const {manifest}=await fixture(t);
  for(const patch of [
    m=>{m.assets[0].transform[0]=2;},
    m=>{m.assets[0].uri+="/other";},
    m=>{m.assets[0].required=false;},
    m=>{m.assets[0].dependencies=[m.assets[0].id];},
    m=>{m.assets[0].dependencies=["skyline"];},
    m=>{m.assets[0].id=m.assets[1].id;},
    m=>{m.chunks[0].assetIds.pop();},
    m=>{m.regions[0].bounds.max[1]=1;},
    m=>{m.assets[0].source=" ";},
    m=>{m.motion.required=["dynamic-rigid-surface"];},
  ]) {
    const invalid=structuredClone(manifest);patch(invalid);
    assert.throws(()=>validateHybridManifest(invalid));
  }
});

test("rechecks asset bytes, geometry roles and local recipe provenance",async t=>{
  const {dir,manifest}=await fixture(t);
  const file=path.join(dir,"manifest.json"), collision=manifest.assets.find(a=>a.role==="collision");
  const visual=manifest.assets.find(a=>a.role==="mesh");
  const replaced=structuredClone(manifest);
  Object.assign(replaced.assets.find(a=>a.role==="collision"),{uri:visual.uri,sha256:visual.sha256,byteLength:visual.byteLength,bounds:visual.bounds});
  await writeFile(file,JSON.stringify(replaced));
  await assert.rejects(verifyHybridPackage(dir),/physical surface identity/);
  collision.source="Another author";
  await writeFile(file,JSON.stringify(manifest));
  await assert.rejects(verifyHybridPackage(dir,{reproduce:true}),/provenance/);
  const bytes=await readFile(path.join(dir,collision.uri));
  bytes[bytes.length-1]^=1;
  await writeFile(path.join(dir,collision.uri),bytes);
  assert.notEqual(digest(bytes),collision.sha256);
  await assert.rejects(verifyHybridPackage(dir),/digest mismatch/);
});
