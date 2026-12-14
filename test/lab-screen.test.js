import test from "node:test";
import assert from "node:assert/strict";
import { DescriptorArchive, explorationProxy } from "../lab/core/archive.js";
import { describeSkeleton, describeWorld } from "../lab/core/descriptors.js";
import { SCREENING_DEFAULTS, screenWorld, screeningReasons, structuralFingerprint } from "../lab/core/screen.js";
import { generateWorld } from "../lab/worlds/index.js";

const build = (seed) => generateWorld(seed, { method: "grammar", theme: "silk-expanse" });
const describe = (world) => describeWorld(world, describeSkeleton(world.skeleton));

test("the same seed always lands in the same screening cell", () => {
  const a = screenWorld(build(1000), { descriptor: describe(build(1000)) });
  const b = screenWorld(build(1000), { descriptor: describe(build(1000)) });
  assert.equal(structuralFingerprint(build(1000).skeleton), structuralFingerprint(build(1000).skeleton));
  assert.equal(a.duplicateOf, b.duplicateOf === null ? null : b.duplicateOf);
  assert.deepEqual(a.reasons, b.reasons);
});

test("a sweep flags later seeds that repeat an earlier structure", () => {
  const seen = new Map();
  const first = screenWorld(build(1000), { descriptor: describe(build(1000)), seen });
  assert.equal(first.duplicateOf, null);
  assert.equal(first.unique, true);
  const again = screenWorld(build(1000), { descriptor: describe(build(1000)), seen });
  assert.equal(again.duplicateOf, 1000);
  assert.equal(again.passes, false);
});

test("screening reasons are proxies and stay inspectable", () => {
  const descriptor = describe(build(1000));
  assert.deepEqual(screeningReasons(descriptor, SCREENING_DEFAULTS), screeningReasons(descriptor));
  const flat = screeningReasons({ ...descriptor, heightRangeM: 1, edges: 2, branchNodes: 0, connected: false });
  assert.deepEqual(flat.sort(), ["disconnected", "flat", "no-branch", "too-small"]);
});

test("the archive keeps the best proxy per descriptor cell", () => {
  const archive = new DescriptorArchive();
  const low = { seed: 1, descriptor: { cycles: 1, branchDensityPerKm: 0.5, heightRangeM: 100, runs: { count: 3 } } };
  const high = { seed: 2, descriptor: { ...low.descriptor, runs: { count: 4 } } };
  assert.equal(archive.add(low).inserted, true);
  const second = archive.add(high);
  assert.equal(second.inserted, true);
  assert.equal(second.replaced, 1);
  assert.equal(archive.add({ seed: 3, descriptor: low.descriptor }).inserted, false);
  assert.equal(archive.cells.size, 1);
  assert.equal(archive.entries()[0].seed, 2);
});

test("the archive separates worlds that differ in one descriptor", () => {
  const archive = new DescriptorArchive();
  const base = { cycles: 0, branchDensityPerKm: 0.2, heightRangeM: 40, runs: { count: 2 } };
  archive.add({ seed: 1, descriptor: base });
  archive.add({ seed: 2, descriptor: { ...base, cycles: 3 } });
  archive.add({ seed: 3, descriptor: { ...base, heightRangeM: 390 } });
  assert.equal(archive.cells.size, 3);
  assert.ok(archive.coverage.fraction > 0);
});

test("the exploration proxy rewards optional flights, not raw size", () => {
  const chain = { runs: { count: 2 }, cycles: 0, branchNodes: 0, pocketNodes: 0 };
  const network = { runs: { count: 6 }, cycles: 2, branchNodes: 3, pocketNodes: 1 };
  assert.ok(explorationProxy(network) > explorationProxy(chain));
  assert.ok(explorationProxy(chain) > 0);
});
