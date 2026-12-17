import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateWorld } from "../lab/worlds/index.js";
import { checkHostProfile, compileLabPackage, exportLabPackage } from "../lab/export/package.js";
import { measureLabPackage } from "../lab/export/measure.js";
import { verifyHybridPackage } from "../src/hybrid-world.js";

const build = (seed) => generateWorld(seed, { method: "grammar", theme: "silk-expanse" });

test("a seed rebuilds the same world", () => {
  const a = build(1000), b = build(1000);
  assert.deepEqual(a.routes, b.routes);
  assert.deepEqual(a.anchors, b.anchors);
  assert.deepEqual(a.spawn, b.spawn);
  assert.equal(a.stats.triangles, b.stats.triangles);
});

test("a world fits the host import profile", () => {
  for (const seed of [1000, 16838]) assert.deepEqual(checkHostProfile(build(seed)), []);
});

test("visual and collision geometry are separate assets", async () => {
  const world = build(1000);
  const { assets } = await compileLabPackage(world);
  const mesh = assets.find((asset) => asset.role === "mesh");
  const collision = assets.find((asset) => asset.role === "collision");
  assert.notEqual(mesh.sha256, collision.sha256);
  assert.ok(world.stats.visualTriangles > 0);
  assert.ok(world.stats.collisionTriangles > 0);
});

test("every route keeps a named support surface one glide clearance below it", async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "v2w-lab-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const seed of [1000, 16838]) {
    const target = path.join(dir, "seed-" + seed);
    const report = await exportLabPackage(build(seed), target);
    assert.deepEqual(report.hostProblems, []);
    const verified = await verifyHybridPackage(target);
    assert.equal(verified.routeCount, build(seed).routes.length);
    assert.ok(verified.surfaceCount >= verified.routeCount);
    const measured = await measureLabPackage(target);
    assert.equal(measured.ok, true, measured.problems.join("; "));
    for (const route of measured.routes) {
      assert.ok(route.maxSupportErrorM < 0.001, `seed ${seed} route ${route.id}`);
      assert.ok(route.minimumClearanceM > 3.2, `seed ${seed} route ${route.id}`);
    }
  }
});
