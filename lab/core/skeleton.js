// Flight skeleton: a 3D graph whose edges are curvature-bounded flight paths.
//
// Every edge is produced by a rate-limited turtle, so a path can never bend
// tighter than the stock aircraft can turn. Feasibility is therefore a
// property of construction rather than a rejection filter, which is what makes
// large seed sweeps affordable.
import { rng } from "./rng.js";
import { add, canonical, dist, dot, len, madd, norm, scale, sub } from "./vec.js";
import { curveStats, resample } from "./curve.js";
import { STOCK_LIMITS } from "./envelope.js";

export const DEFAULT_BOUNDS = Object.freeze({
  min: Object.freeze([-1100, 60, -2600]),
  max: Object.freeze([1100, 700, 320]),
});

export const DEFAULT_PARAMS = Object.freeze({
  targetEdges: 9,
  maxDepth: 8,
  lengthMin: 260,
  lengthMax: 620,
  turnMax: 0.85,
  pitchMax: 0.32,
  forkAngle: 0.55,
  forkChance: 0.3,
  helixChance: 0.12,
  mergeChance: 0.2,
  loopChance: 0.12,
  pocketChance: 0.1,
  climbBias: 0,
  spacing: 6,
  maxAttempts: 14,
});

const direction = (yaw, pitch) => [
  Math.sin(yaw) * Math.cos(pitch),
  Math.sin(pitch),
  -Math.cos(yaw) * Math.cos(pitch),
];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clampPitch = (pitch, limits) => Math.max(-limits.maxPitchRad, Math.min(limits.maxPitchRad, pitch));

function arcPoints(state, length, yawDelta, pitchDelta, limits, step = 3) {
  const steps = Math.max(2, Math.ceil(length / step));
  const points = [state.p.slice()];
  let p = state.p.slice();
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const d = direction(
      state.yaw + yawDelta * t,
      clampPitch(state.pitch + pitchDelta * t, limits),
    );
    p = madd(p, d, length / steps);
    points.push(p.slice());
  }
  return {
    points,
    end: {
      p: p.slice(),
      yaw: state.yaw + yawDelta,
      pitch: clampPitch(state.pitch + pitchDelta, limits),
    },
  };
}

// The minimum length an arc of this total turn needs to respect the envelope.
export function arcLengthFor(yawDelta, pitchDelta, limits = STOCK_LIMITS) {
  const angle = Math.hypot(yawDelta, pitchDelta);
  return angle > 1e-9 ? angle / limits.maxCurvature : 0;
}

function helixPoints(state, turns, radius, climb, side, limits, step = 3) {
  const total = Math.PI * 2 * turns;
  const steps = Math.max(8, Math.ceil((total * radius) / step));
  const right = [Math.cos(state.yaw), 0, Math.sin(state.yaw)];
  const center = madd(state.p, right, side * radius);
  const from = sub(state.p, center);
  const points = [state.p.slice()];
  let p = state.p.slice();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, a = side * total * t;
    const c = Math.cos(a), s = Math.sin(a);
    // Rotate the centre offset in the horizontal plane, then lift.
    const x = from[0] * c - from[2] * s, z = from[0] * s + from[2] * c;
    p = [center[0] + x, center[1] + from[1] + climb * t, center[2] + z];
    points.push(p.slice());
  }
  const last = points.at(-1), before = points.at(-2);
  const d = norm(sub(last, before));
  return {
    points,
    end: {
      p: last.slice(),
      yaw: Math.atan2(d[0], -d[2]),
      pitch: clampPitch(Math.asin(Math.max(-1, Math.min(1, d[1]))), limits),
    },
  };
}

// Pure pursuit with a turn-rate ceiling. Used for merges, loops and returns,
// so those edges obey the same curvature bound as the authored arcs.
export function steerTo(state, target, limits = STOCK_LIMITS, options = {}) {
  const step = options.step ?? 4;
  const budget = options.budget ?? 2400;
  const capture = options.capture ?? 60;
  const tolerance = options.tolerance ?? 0.08;
  const maxTurn = limits.maxCurvature * step * (options.rateScale ?? 0.9);
  const points = [state.p.slice()];
  let p = state.p.slice(), yaw = state.yaw, pitch = state.pitch, travelled = 0;
  for (let guard = 0; guard < 8000; guard++) {
    const to = sub(target, p), remaining = len(to);
    if (remaining <= capture) {
      // Arrive along the current heading and close the last stretch as a
      // straight chord. Snapping from an unaligned heading would show up as a
      // curvature spike at the junction.
      const heading = direction(yaw, pitch);
      const cos = dot(heading, scale(to, 1 / Math.max(remaining, 1e-9)));
      const wantPitch = Math.asin(Math.max(-1, Math.min(1, to[1] / Math.max(remaining, 1e-6))));
      const withinSlope = Math.abs(wantPitch) <= limits.maxPitchRad * 0.98;
      if (withinSlope && Math.acos(Math.max(-1, Math.min(1, cos))) <= tolerance) {
        points.push(target.slice());
        return { points, end: { p: target.slice(), yaw, pitch }, travelled: travelled + remaining };
      }
    }
    if (travelled > budget) return null;
    const wantYaw = Math.atan2(to[0], -to[2]);
    const wantPitch = Math.asin(Math.max(-1, Math.min(1, to[1] / Math.max(remaining, 1e-6))));
    let dy = wrap(wantYaw - yaw), dp = wantPitch - pitch;
    // Yaw and pitch share one turn budget: clamping them separately would let
    // the combined bend reach sqrt(2) times the curvature bound.
    const turn = Math.hypot(dy, dp);
    if (turn > maxTurn) { dy *= maxTurn / turn; dp *= maxTurn / turn; }
    yaw = wrap(yaw + dy);
    pitch = clampPitch(pitch + dp, limits);
    p = madd(p, direction(yaw, pitch), step);
    travelled += step;
    points.push(p.slice());
  }
  return null;
}

function key(i, j, k) { return i + "," + j + "," + k; }

const endKey = (p) => p.map((v) => Math.round(v * 10)).join(",");
const nearEnd = (p, ends, radius) => {
  for (const end of ends) if (dist(p, end) <= radius) return endKey(end);
  return null;
};

const NODE_RADIUS_M = 120;
// Arc length around a shared node inside which the attached routes must stay
// coplanar. Two routes that meet at a node have overlapping support sheets
// there, so a branch that immediately climbs or dives would fly through its
// neighbour's sheet.
export const JUNCTION_ZONE_M = 45;

export class CorridorGrid {
  constructor(cell, limits = STOCK_LIMITS, spacing = 6) {
    this.cell = cell;
    this.cells = new Map();
    // A support sheet hangs `supportDropM` below its own route, so a route
    // that runs laterally close to another corridor must stay coplanar with it
    // or drop clear of the sheet. Everything between those two heights is
    // where one corridor would fly through the other's surface.
    this.band = {
      lo: limits.supportDropM - limits.obstacleClearanceM,
      hi: limits.supportDropM + limits.sheetThicknessM + limits.obstacleClearanceM,
      reach: limits.sheetFloorHalfM + limits.obstacleClearanceM + spacing,
    };
  }
  insert(edgeIndex, points, stride = 1) {
    const ends = [points[0], points.at(-1)];
    for (let i = 0; i < points.length; i += stride) {
      const p = points[i], k = key(
        Math.floor(p[0] / this.cell), Math.floor(p[1] / this.cell), Math.floor(p[2] / this.cell));
      if (!this.cells.has(k)) this.cells.set(k, []);
      this.cells.get(k).push({
        edge: edgeIndex, p,
        near: nearEnd(p, ends, NODE_RADIUS_M),
        zone: nearEnd(p, ends, JUNCTION_ZONE_M),
      });
    }
  }
  // Smallest distance from the probe points to any registered corridor.
  // Points that both sit close to the same node are the junction itself.
  clearance(points, exclude = -1, stride = 1) {
    const ends = [points[0], points.at(-1)];
    let best = Infinity;
    for (let i = 0; i < points.length; i += stride) {
      const p = points[i], mine = nearEnd(p, ends, NODE_RADIUS_M);
      const ci = [0, 1, 2].map((a) => Math.floor(p[a] / this.cell));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.cells.get(key(ci[0] + dx, ci[1] + dy, ci[2] + dz));
        if (!bucket) continue;
        for (const other of bucket) {
          if (other.edge === exclude) continue;
          if (mine !== null && other.near === mine) continue;
          const d = dist(p, other.p);
          if (d < best) best = d;
        }
      }
    }
    return best;
  }
  // True when a probe point would fly through the support sheet of another
  // corridor. Pairs that both sit inside the flat zone of a shared node are
  // exempt: there the routes are coplanar by the junction rule.
  sheetConflict(points, exclude = -1, stride = 1) {
    const ends = [points[0], points.at(-1)];
    for (let i = 0; i < points.length; i += stride) {
      const p = points[i], mine = nearEnd(p, ends, JUNCTION_ZONE_M);
      const ci = [0, 1, 2].map((a) => Math.floor(p[a] / this.cell));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.cells.get(key(ci[0] + dx, ci[1] + dy, ci[2] + dz));
        if (!bucket) continue;
        for (const other of bucket) {
          if (other.edge === exclude) continue;
          if (mine !== null && other.zone === mine) continue;
          if (Math.hypot(p[0] - other.p[0], p[2] - other.p[2]) >= this.band.reach) continue;
          const dy = Math.abs(p[1] - other.p[1]);
          if (dy > this.band.lo && dy < this.band.hi) return true;
        }
      }
    }
    return false;
  }
}

/** True when an edge stays within `flat` of the node height for `zone` metres. */
export function junctionFlat(points, nodeP, fromStart, zone = JUNCTION_ZONE_M, flat = 1) {
  const ordered = fromStart ? points : [...points].reverse();
  let travelled = 0;
  for (let i = 1; i < ordered.length; i++) {
    travelled += dist(ordered[i - 1], ordered[i]);
    if (travelled > zone) break;
    if (Math.abs(ordered[i][1] - nodeP[1]) > flat) return false;
  }
  return true;
}

function selfClearance(points, stride = 2) {
  let best = Infinity;
  const step = Math.max(1, Math.round(40 / (stride || 1)));
  for (let i = 0; i < points.length; i += stride) {
    for (let j = i + step; j < points.length; j += stride) {
      const d = dist(points[i], points[j]);
      if (d < best) best = d;
    }
  }
  return best;
}

const inBounds = (p, bounds, margin) =>
  p.every((v, i) => v >= bounds.min[i] + margin && v <= bounds.max[i] - margin);

function finalize(points, spacing) {
  // Canonical metre values: trigonometric results can differ in the last
  // binary64 place between CPU targets, and every downstream artefact
  // (geometry, routes, descriptors) inherits that difference otherwise.
  return resample(points, spacing).map(canonical);
}

/**
 * Flight graph grammar. Each tip applies one production per step:
 * extend, fork, helix, merge, loop, pocket or terminate.
 */
export function grammarSkeleton(seed, params = {}, options = {}) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const limits = options.limits ?? STOCK_LIMITS;
  const bounds = options.bounds ?? DEFAULT_BOUNDS;
  const r = rng(seed, "grammar");
  const spacing = p.spacing;
  const nodes = [], edges = [];
  const grid = new CorridorGrid(limits.corridorSeparationM, limits, spacing);
  const rejections = { curvature: 0, bounds: 0, separation: 0, sheet: 0, junction: 0, self: 0, unreachable: 0, "no-target": 0 };
  const reject = (code, kind) => {
    rejections[code]++;
    const k = code + ":" + kind;
    rejections.byKind = rejections.byKind ?? {};
    rejections.byKind[k] = (rejections.byKind[k] ?? 0) + 1;
  };

  const entry = { id: "n0", p: [0, bounds.min[1] + 150, bounds.max[2] - 120], yaw: 0, pitch: 0, kind: "entry", depth: 0, lineage: [0] };
  nodes.push(entry);
  const tips = [{ node: 0, depth: 0, yaw: 0, pitch: 0, attempts: 0, lineage: [0] }];
  const degree = [0];

  // When a straight continuation would leave the district, steer back toward
  // its centre. Folding is what produces returning paths and cycles.
  function fold(state, length, yawDelta, pitchDelta) {
    const reach = Math.max(length, 260);
    const end = madd(state.p, direction(state.yaw, state.pitch), reach);
    const margin = 190;
    const outside = [0, 1, 2].some((i) => end[i] < bounds.min[i] + margin || end[i] > bounds.max[i] - margin);
    if (!outside) return { yaw: yawDelta, pitch: pitchDelta };
    const center = [0, 1, 2].map((i) => (bounds.min[i] + bounds.max[i]) / 2);
    const to = sub(center, state.p);
    const wantYaw = Math.atan2(to[0], -to[2]);
    const wantPitch = Math.atan2(to[1], Math.hypot(to[0], to[2]));
    return {
      yaw: Math.max(-p.turnMax * 1.7, Math.min(p.turnMax * 1.7, wrap(wantYaw - state.yaw))),
      pitch: Math.max(-p.pitchMax, Math.min(p.pitchMax, wantPitch - state.pitch)),
    };
  }

  // Routes that meet at a node share the sheets under that node, so every
  // route attached to a shared node has to stay coplanar with it for a short
  // zone. This covers the new edge and the edges that were already there.
  const flat = limits.supportDropM - limits.obstacleClearanceM;
  function zoneOk(nodeIndex, dense, fromStart) {
    const nodeP = nodes[nodeIndex].p;
    if (!junctionFlat(dense, nodeP, fromStart, JUNCTION_ZONE_M, flat)) return false;
    for (const edge of edges) {
      if (edge.a === nodeIndex && !junctionFlat(edge.points, nodeP, true, JUNCTION_ZONE_M, flat)) return false;
      if (edge.b === nodeIndex && !junctionFlat(edge.points, nodeP, false, JUNCTION_ZONE_M, flat)) return false;
    }
    return true;
  }

  function commit(points, kind, fromNode, endState, nodeKind) {
    const dense = finalize(points, spacing);
    const stats = curveStats(dense, 2);
    if (stats.curvatureMax > limits.maxCurvature * 1.02) { reject("curvature", kind); return null; }
    if (!inBounds(dense[0], bounds, 30) || !inBounds(dense.at(-1), bounds, 30)) { reject("bounds", kind); return null; }
    if (dense.some((q) => !inBounds(q, bounds, 4))) { reject("bounds", kind); return null; }
    // Only a real junction (three or more routes) has to be coplanar. A node
    // where one route simply continues into the next is a waypoint in a single
    // corridor, and its sheets already line up.
    const startJunction = degree[fromNode] >= 2;
    const endJunction = endState.node !== undefined && degree[endState.node] >= 2;
    if (startJunction && !zoneOk(fromNode, dense, true)) { reject("junction", kind); return null; }
    if (endJunction && !zoneOk(endState.node, dense, false)) { reject("junction", kind); return null; }
    if (grid.clearance(dense) < limits.corridorSeparationM) { reject("separation", kind); return null; }
    if (grid.sheetConflict(dense)) { reject("sheet", kind); return null; }
    if (selfClearance(dense) < limits.corridorSeparationM * 0.8) { reject("self", kind); return null; }
    let toNode;
    if (endState.node !== undefined) toNode = endState.node;
    else {
      toNode = nodes.length;
      nodes.push({
        id: "n" + toNode, p: dense.at(-1).slice(), yaw: endState.yaw, pitch: endState.pitch, kind: nodeKind,
        depth: (nodes[fromNode].depth ?? 0) + 1,
        lineage: [...(nodes[fromNode].lineage ?? [fromNode]), toNode],
      });
      degree.push(0);
    }
    const index = edges.length;
    edges.push({
      id: "e" + index, a: fromNode, b: toNode, kind,
      points: dense, stats,
    });
    degree[fromNode]++; degree[toNode]++;
    grid.insert(index, dense);
    return { index, toNode, end: endState };
  }

  function tryArc(tip, length, yawDelta, pitchDelta, kind = "trunk", nodeKind = "junction") {
    const state = { p: nodes[tip.node].p, yaw: tip.yaw, pitch: tip.pitch };
    const steered = fold(state, length, yawDelta, pitchDelta);
    const need = arcLengthFor(steered.yaw, steered.pitch, limits);
    const arc = arcPoints(state, Math.max(length, need * 1.15), steered.yaw, steered.pitch, limits);
    return commit(arc.points, kind, tip.node, arc.end, nodeKind);
  }

  function tryHelix(tip) {
    const side = r.chance(0.5) ? 1 : -1;
    const radius = Math.max(limits.designTurnRadiusM * 1.2, r.range(95, 190));
    const turns = r.pick([1, 1.5, 2]);
    const run = 2 * Math.PI * radius * turns;
    const limit = Math.tan(limits.maxPitchRad) * run * 0.8;
    // Enter at the pitch the helix itself climbs, so the junction stays smooth.
    const climb = Math.max(-limit, Math.min(limit, Math.tan(tip.pitch) * run + r.range(-25, 25)));
    const state = { p: nodes[tip.node].p, yaw: tip.yaw, pitch: 0 };
    const helix = helixPoints(state, turns, radius, climb, side, limits);
    return commit(helix.points, "helix", tip.node, helix.end, "junction");
  }

  function candidateTargets(tip, minDistance, maxDistance, mode) {
    const origin = nodes[tip.node].p, out = [];
    const lineage = tip.lineage ?? [];
    for (let i = 0; i < nodes.length; i++) {
      if (i === tip.node || degree[i] > 3) continue;
      if (edges.some((e) => (e.a === tip.node && e.b === i) || (e.b === tip.node && e.a === i))) continue;
      // A loop closes a cycle on the tip's own branch; a merge joins a
      // different branch. Keeping them apart is what makes the two productions
      // measurably different topologies rather than two labels for one rule.
      const onBranch = lineage.includes(i);
      if (mode === "loop" ? !onBranch : mode === "merge" ? onBranch : false) continue;
      const d = dist(origin, nodes[i].p);
      if (d < minDistance || d > maxDistance) continue;
      out.push({ index: i, d });
    }
    return out;
  }

  function tryLink(tip, kind) {
    const state = { p: nodes[tip.node].p, yaw: tip.yaw, pitch: tip.pitch };
    const targets = candidateTargets(tip, 180, 900, kind);
    if (!targets.length) { reject("no-target", kind); return null; }
    const chosen = r.pick(targets);
    const path = steerTo(state, nodes[chosen.index].p, limits, { budget: 2000 });
    if (!path) { reject("unreachable", kind); return null; }
    return commit(path.points, kind, tip.node, { node: chosen.index, yaw: path.end.yaw, pitch: path.end.pitch });
  }

  // A branch can also sprout from a node that still has spare degree. Budding
  // keeps the graph growing after a terminal production, which is what turns a
  // chain into a network.
  const budded = new Set();
  function bud() {
    const candidates = [];
    for (let i = 0; i < nodes.length; i++) {
      if (budded.has(i) || degree[i] > 2 || nodes[i].kind === "pocket") continue;
      candidates.push(i);
    }
    if (!candidates.length) return false;
    const index = r.pick(candidates);
    budded.add(index);
    const node = nodes[index];
    tips.push({
      node: index, depth: node.depth ?? 0, yaw: node.yaw, pitch: node.pitch,
      attempts: 0, lineage: node.lineage ?? [index], bud: true,
    });
    return true;
  }

  const generation = { iterations: 0, attempts: 0, forks: 0, buds: 0, diedDepth: 0, diedAttempts: 0 };
  while (edges.length < p.targetEdges) {
    if (!tips.length) {
      if (generation.buds >= (p.maxBuds ?? 8) || !bud()) break;
      generation.buds++;
    }
    generation.iterations++;
    const slot = Math.floor(r.next() * tips.length);
    const tip = tips[slot];
    if (tip.depth >= p.maxDepth || tip.attempts > p.maxAttempts) {
      if (tip.depth >= p.maxDepth) generation.diedDepth++; else generation.diedAttempts++;
      tips.splice(slot, 1);
      continue;
    }
    tip.attempts++;
    generation.attempts++;
    const lineage = tip.lineage ?? [tip.node];

    const roll = r.next();
    let result = null;
    if (tip.depth === 0 && !tip.bud) {
      // The entry always opens with a level straight so the spawn is readable.
      result = tryArc(tip, r.range(320, 460), 0, 0, "trunk", "junction");
      if (result) tips[slot] = { node: result.toNode, depth: tip.depth + 1, yaw: result.end.yaw, pitch: result.end.pitch, attempts: 0, lineage: [...lineage, result.toNode] };
      continue;
    }
    const stubborn = tip.attempts > p.maxAttempts / 2;
    if (tip.bud && !tip.grown) {
      // A bud has to leave the corridor it sprouted from, so its first
      // production is always a diverging arc.
      tip.grown = true;
      const side = r.chance(0.5) ? 1 : -1;
      result = tryArc(tip, r.range(p.lengthMin, p.lengthMax), side * r.range(0.45, p.turnMax),
        r.range(-p.pitchMax, p.pitchMax) + p.climbBias);
    } else if (roll < p.helixChance) result = tryHelix(tip);
    else if (roll < p.helixChance + p.mergeChance) result = tryLink(tip, "merge");
    else if (roll < p.helixChance + p.mergeChance + p.loopChance) result = tryLink(tip, "loop");
    else if (roll < p.helixChance + p.mergeChance + p.loopChance + p.pocketChance) {
      const side = r.chance(0.5) ? 1 : -1;
      result = tryArc(tip, r.range(140, 240), side * r.range(0.5, 0.8), r.range(-0.2, 0.25), "hidden", "pocket");
    } else if (roll < p.helixChance + p.mergeChance + p.loopChance + p.pocketChance + p.forkChance) {
      const base = r.range(p.forkAngle * 0.7, p.forkAngle * 1.3);
      const first = tryArc(tip, r.range(p.lengthMin, p.lengthMax), base, r.range(-p.pitchMax, p.pitchMax) + p.climbBias);
      if (first) {
        const second = tryArc(tip, r.range(p.lengthMin * 0.8, p.lengthMax), -base * r.range(0.8, 1.2),
          r.range(-p.pitchMax, p.pitchMax) + p.climbBias);
        if (second) {
          generation.forks++;
          tips.splice(slot, 1);
          tips.push(
            { node: first.toNode, depth: tip.depth + 1, yaw: first.end.yaw, pitch: first.end.pitch, attempts: 0, lineage: [...lineage, first.toNode] },
            { node: second.toNode, depth: tip.depth + 1, yaw: second.end.yaw, pitch: second.end.pitch, attempts: 0, lineage: [...lineage, second.toNode] },
          );
          continue;
        }
        result = first;
      }
    } else {
      const yawDelta = stubborn ? r.range(-p.turnMax, p.turnMax) * 1.6 : r.range(-p.turnMax, p.turnMax);
      result = tryArc(tip, r.range(p.lengthMin, p.lengthMax), yawDelta,
        r.range(-p.pitchMax, p.pitchMax) + p.climbBias);
    }

    if (!result) continue;
    // A pocket is a hidden dead end: the branch stops there by design.
    const kind = edges[result.index].kind;
    if (result.end.node === undefined && kind !== "hidden") {
      tips[slot] = { node: result.toNode, depth: tip.depth + 1, yaw: result.end.yaw, pitch: result.end.pitch, attempts: 0, lineage: [...lineage, result.toNode] };
    } else {
      tips.splice(slot, 1);
    }
  }

  return finishSkeleton({ seed, method: "grammar", params: p, bounds, nodes, edges, rejections, generation });
}

export function finishSkeleton(skeleton) {
  const { nodes, edges } = skeleton;
  const degrees = nodes.map(() => 0);
  for (const e of edges) { degrees[e.a]++; degrees[e.b]++; }
  for (const [i, node] of nodes.entries()) {
    node.degree = degrees[i];
    if (node.kind === "junction" && degrees[i] === 1) node.kind = "terminal";
  }
  const order = nodes.map((n) => n.p);
  const marks = edges.map((e) => e.stats.lengthM);
  skeleton.summary = {
    nodes: nodes.length,
    edges: edges.length,
    totalLengthM: marks.reduce((a, b) => a + b, 0),
  };
  skeleton.nodePositions = order;
  return skeleton;
}

/** Structural and geometric checks shared by every skeleton method. */
export function validateSkeleton(skeleton, options = {}) {
  const limits = options.limits ?? STOCK_LIMITS;
  const bounds = skeleton.bounds;
  const violations = [];
  const add = (code, detail) => violations.push({ code, ...detail });
  if (!skeleton.edges.length) add("empty", {});
  const seen = new Set();
  for (const edge of skeleton.edges) {
    if (seen.has(edge.id)) add("duplicate-edge", { edge: edge.id });
    seen.add(edge.id);
    const stats = edge.stats ?? curveStats(edge.points, 2);
    if (stats.curvatureMax > limits.maxCurvature * 1.02)
      add("curvature", { edge: edge.id, value: stats.curvatureMax, limit: limits.maxCurvature });
    if (stats.maxSlope > limits.maxSlope * 1.02)
      add("slope", { edge: edge.id, value: stats.maxSlope, limit: limits.maxSlope });
    if (stats.lengthM < 60) add("short-edge", { edge: edge.id, value: stats.lengthM });
    for (const p of edge.points) {
      if (!inBounds(p, bounds, 0)) { add("bounds", { edge: edge.id }); break; }
    }
    const expected = skeleton.nodes[edge.a]?.p, actual = edge.points[0];
    if (!expected || dist(expected, actual) > 1e-6) add("detach-start", { edge: edge.id });
    const endNode = skeleton.nodes[edge.b]?.p, end = edge.points.at(-1);
    if (!endNode || dist(endNode, end) > 1e-6) add("detach-end", { edge: edge.id });
  }
  const flat = limits.supportDropM - limits.obstacleClearanceM;
  for (const edge of skeleton.edges) {
    for (const [nodeIndex, fromStart] of [[edge.a, true], [edge.b, false]]) {
      const node = skeleton.nodes[nodeIndex];
      // Only a real junction carries a coplanar zone; a degree-two node is a
      // waypoint inside one corridor.
      if (!node || (node.degree ?? 0) < 3) continue;
      if (!junctionFlat(edge.points, node.p, fromStart, JUNCTION_ZONE_M, flat)) {
        add("junction", { edge: edge.id, node: node.id });
      }
    }
  }
  const grid = new CorridorGrid(limits.corridorSeparationM, limits);
  for (const [i, edge] of skeleton.edges.entries()) grid.insert(i, edge.points);
  for (const [i, edge] of skeleton.edges.entries()) {
    const d = grid.clearance(edge.points, i);
    if (d < limits.corridorSeparationM * 0.85)
      add("separation", { edge: edge.id, value: d, limit: limits.corridorSeparationM });
    if (grid.sheetConflict(edge.points, i)) add("sheet", { edge: edge.id });
  }
  const components = componentCount(skeleton);
  if (components > 1) add("disconnected", { value: components });
  return { ok: violations.length === 0, violations };
}

export function componentCount(skeleton) {
  const parent = skeleton.nodes.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (const e of skeleton.edges) parent[find(e.a)] = find(e.b);
  return new Set(skeleton.nodes.map((_, i) => find(i))).size;
}

export { add, scale };
