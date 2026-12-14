import test from "node:test";
import assert from "node:assert/strict";
import { STOCK_LIMITS } from "../lab/core/envelope.js";
import {
  DEFAULT_PARAMS, JUNCTION_ZONE_M, grammarSkeleton, junctionFlat, steerTo, validateSkeleton,
} from "../lab/core/skeleton.js";
import { curveStats, resample } from "../lab/core/curve.js";

const SEEDS = [1000, 16838, 40595, 72271];
const fingerprint = (skeleton) => skeleton.edges
  .map((edge) => edge.points.map((p) => p.join("/")).join(" ")).join("|");

test("the same seed rebuilds the same flight graph", () => {
  for (const seed of SEEDS) assert.equal(fingerprint(grammarSkeleton(seed)), fingerprint(grammarSkeleton(seed)));
});

test("different seeds build different graphs", () => {
  const prints = new Set(SEEDS.map((seed) => fingerprint(grammarSkeleton(seed))));
  assert.equal(prints.size, SEEDS.length);
});

test("generated graphs satisfy their own validator", () => {
  for (const seed of SEEDS) {
    const skeleton = grammarSkeleton(seed);
    const report = validateSkeleton(skeleton);
    assert.deepEqual(report.violations, [], `seed ${seed}`);
  }
});

test("no edge bends tighter than the stock aircraft can turn", () => {
  for (const seed of SEEDS) {
    for (const edge of grammarSkeleton(seed).edges) {
      const stats = curveStats(edge.points, 2);
      assert.ok(stats.curvatureMax <= STOCK_LIMITS.maxCurvature * 1.02, `seed ${seed} edge ${edge.id}`);
      assert.ok(stats.maxSlope <= STOCK_LIMITS.maxSlope * 1.02, `seed ${seed} edge ${edge.id}`);
    }
  }
});

test("every route attached to a real junction stays coplanar through the zone", () => {
  const flat = STOCK_LIMITS.supportDropM - STOCK_LIMITS.obstacleClearanceM;
  for (const seed of SEEDS) {
    const skeleton = grammarSkeleton(seed);
    for (const edge of skeleton.edges) {
      for (const [nodeIndex, fromStart] of [[edge.a, true], [edge.b, false]]) {
        const node = skeleton.nodes[nodeIndex];
        if ((node.degree ?? 0) < 3) continue;
        assert.ok(junctionFlat(edge.points, node.p, fromStart, JUNCTION_ZONE_M, flat),
          `seed ${seed} edge ${edge.id} at ${node.id}`);
      }
    }
  }
});

test("a level approach arrives level and inside the curvature bound", () => {
  const state = { p: [0, 210, 200], yaw: 0.4, pitch: 0 };
  const target = [-420, 300, -640];
  const path = steerTo(state, target, STOCK_LIMITS, { budget: 2600, levelRun: 120, rateScale: 0.7 });
  assert.ok(path, "the pursuit should reach the target");
  const dense = resample(path.points, 6);
  assert.ok(curveStats(dense, 2).curvatureMax <= STOCK_LIMITS.maxCurvature * 1.02);
  assert.ok(Math.abs(path.end.pitch) < 0.02);
  const flat = STOCK_LIMITS.supportDropM - STOCK_LIMITS.obstacleClearanceM;
  assert.ok(junctionFlat(dense, target, false, JUNCTION_ZONE_M, flat));
});

test("the graph reaches its target size and stays connected", () => {
  for (const seed of SEEDS) {
    const skeleton = grammarSkeleton(seed);
    assert.ok(skeleton.edges.length >= DEFAULT_PARAMS.targetEdges - 2, `seed ${seed}`);
    assert.equal(skeleton.summary.nodes > 0, true);
    assert.equal(validateSkeleton(skeleton).violations.some((v) => v.code === "disconnected"), false);
  }
});
