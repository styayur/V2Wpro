import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { measureAbyss } from "../src/abyss-validation.js";
import { exportHybridPackage, verifyHybridPackage } from "../src/hybrid-world.js";

const sample="examples/verdant-abyss";
async function generate(t,seed) {
  const root=await mkdtemp(path.join(tmpdir(),"abyss-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const dir=path.join(root,"package");
  await exportHybridPackage(seed,dir,"verdant-abyss");
  return dir;
}
test("three reproducible canyons, distinct geometry and paired surface tracks",async t=>{
  const hashes=new Set(), lines=new Set();
  for(const seed of [0,630317,4294967295]) {
    const dir=seed===630317?sample:await generate(t,seed);
    const {integrity,measurements}=await measureAbyss(dir);
    assert.equal(integrity.seed,seed);
    assert.equal(integrity.surfaceCount,127);
    assert.equal(integrity.provenance,"reproduced-local-recipe");
    hashes.add(integrity.observedBinding.collisionSha256);
    lines.add(integrity.observedBinding.motionSha256);
    assert.ok(measurements.every(r=>r.minimumClearanceM>5.5 && r.lengthM>900));
    const mesh=await verifyHybridPackage(dir,{includeSplats:false});
    assert.deepEqual(mesh.omitted,["mist-range"]);
    assert.deepEqual(mesh.observedBinding,integrity.observedBinding);
  }
  assert.equal(hashes.size,3);
  assert.equal(lines.size,3);
});
test("rehashing a displaced, misbound or unsafe path cannot make it flyable",async t=>{
  const dir=await generate(t,630317), file=path.join(dir,"manifest.json");
  const manifest=JSON.parse(await readFile(file)), asset=manifest.assets.find(a=>a.role==="motion");
  const old=await readFile(path.join(dir,asset.uri));
  for(const [mutate,reason] of [
    [r=>{r.surfaceId="garden-west-1";},/matching support/],
    [r=>{r.surfaceId="riverbed";},/Missing route support/],
    [r=>{r.points[22][1]+=10;},/matching support/],
    [r=>{r.points[34][1]-=5;},/Hull intersects/],
  ]) {
    const motion=JSON.parse(old);
    mutate(motion.routes[0]);
    const replacement=Buffer.from(JSON.stringify(motion));
    asset.byteLength=replacement.length;
    asset.sha256=createHash("sha256").update(replacement).digest("hex");
    asset.uri="assets/"+asset.sha256+".json";
    await writeFile(path.join(dir,asset.uri),replacement);
    await writeFile(file,JSON.stringify(manifest));
    await assert.rejects(measureAbyss(dir,{reproduce:false}),reason);
  }
  await assert.rejects(exportHybridPackage(1,dir,"elsewhere"),/Unknown world/);
});
