// Computable world descriptors. Every number here is measured from the
// generated skeleton or world, never declared by the generator, so two seeds
// can be compared and an archive can be binned on them.
//
// These are structural proxies. They describe what a seed offers a pilot; they
// do not measure whether flying it is enjoyable.
import { cumulative, curvature, quantile } from "./curve.js";
import { STOCK_LIMITS } from "./envelope.js";
import { CorridorGrid } from "./skeleton.js";

const round = (value, digits = 3) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

function adjacency(skeleton) {
  const adj = skeleton.nodes.map(() => []);
  for (const edge of skeleton.edges) {
    const length = edge.stats?.lengthM ?? 0;
    adj[edge.a].push({ to: edge.b, length, edge });
    adj[edge.b].push({ to: edge.a, length, edge });
  }
  return adj;
}

// Every simple path that starts at the entry. Small graphs only: the count is
// exponential in the worst case, so it is capped and the cap is reported.
export function enumerateRuns(skeleton, { from = 0, cap = 4096 } = {}) {
  const adj = adjacency(skeleton);
  const runs = [];
  let truncated = false;
  const walk = (node, seen, length, kinds) => {
    if (runs.length >= cap) { truncated = true; return; }
    const next = adj[node].filter((link) => !seen.has(link.to));
    if (!next.length) {
      if (node !== from) runs.push({ end: node, lengthM: length, kinds: kinds.slice() });
      return;
    }
    for (const link of next) {
      seen.add(link.to);
      kinds.push(link.edge.kind);
      walk(link.to, seen, length + link.length, kinds);
      kinds.pop();
      seen.delete(link.to);
    }
  };
  walk(from, new Set([from]), 0, []);
  return { runs, truncated };
}

function componentLabels(skeleton) {
  const parent = skeleton.nodes.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (const edge of skeleton.edges) parent[find(edge.a)] = find(edge.b);
  return skeleton.nodes.map((_, i) => find(i));
}

function separationFloor(skeleton, limits) {
  // Measured over a wider horizon than the validator's threshold so the
  // descriptor reports a real distance instead of a bare "far enough".
  const cell = limits.corridorSeparationM * 3;
  const grid = new CorridorGrid(cell);
  for (const [i, edge] of skeleton.edges.entries()) grid.insert(i, edge.points);
  let best = Infinity;
  for (const [i, edge] of skeleton.edges.entries()) {
    const d = grid.clearance(edge.points, i);
    if (d < best) best = d;
  }
  const horizonM = cell * 1.5;
  return { value: Math.min(best, horizonM), capped: best > horizonM, horizonM };
}

function heightLayers(skeleton, band = 60) {
  const bands = new Set();
  for (const edge of skeleton.edges) {
    for (const point of edge.points) bands.add(Math.floor(point[1] / band));
  }
  return bands.size;
}

/**
 * Structural descriptors of a flight skeleton.
 * @param {object} skeleton result of a skeleton method
 * @param {{limits?: object, runs?: boolean}} options
 */
export function describeSkeleton(skeleton, options = {}) {
  const limits = options.limits ?? STOCK_LIMITS;
  const { nodes, edges } = skeleton;
  const labels = componentLabels(skeleton);
  const components = new Set(labels).size;
  const degrees = nodes.map(() => 0);
  for (const edge of edges) { degrees[edge.a]++; degrees[edge.b]++; }

  const totalLengthM = edges.reduce((sum, edge) => sum + (edge.stats?.lengthM ?? 0), 0);
  const branchNodes = degrees.filter((d) => d >= 3).length;
  const terminalNodes = degrees.filter((d) => d === 1).length;
  const kinds = {};
  for (const edge of edges) kinds[edge.kind] = (kinds[edge.kind] ?? 0) + 1;

  const lengths = edges.map((edge) => edge.stats?.lengthM ?? 0).sort((a, b) => a - b);
  const stations = [];
  for (const edge of edges) stations.push(...curvature(edge.points, 2));
  const tight = stations.filter((k) => k > limits.maxCurvature * 0.8).length;

  const ys = [];
  for (const edge of edges) for (const point of edge.points) ys.push(point[1]);

  const separation = separationFloor(skeleton, limits);
  const descriptor = {
    seed: skeleton.seed,
    method: skeleton.method,
    nodes: nodes.length,
    edges: edges.length,
    totalLengthM: round(totalLengthM, 1),
    components,
    connected: components === 1,
    branchNodes,
    branchDensityPerKm: round(branchNodes / Math.max(totalLengthM / 1000, 1e-6)),
    terminalNodes,
    pocketNodes: nodes.filter((n) => n.kind === "pocket").length,
    cycles: edges.length - nodes.length + components,
    kinds,
    edgeLengthM: {
      min: round(lengths[0] ?? 0, 1),
      p50: round(quantile(lengths, 0.5), 1),
      p90: round(quantile(lengths, 0.9), 1),
      max: round(lengths.at(-1) ?? 0, 1),
    },
    curvature: {
      p50: round(quantile(stations, 0.5), 5),
      p90: round(quantile(stations, 0.9), 5),
      max: round(stations.length ? Math.max(...stations) : 0, 5),
      limit: round(limits.maxCurvature, 5),
      tightFraction: round(stations.length ? tight / stations.length : 0, 4),
    },
    heightRangeM: round(ys.length ? Math.max(...ys) - Math.min(...ys) : 0, 1),
    heightLayers: heightLayers(skeleton),
    slopeMax: round(edges.reduce((m, edge) => Math.max(m, edge.stats?.maxSlope ?? 0), 0), 4),
    separationMinM: round(separation.value, 2),
    separationCapped: separation.capped,
    separationHorizonM: round(separation.horizonM, 1),
    rejections: skeleton.rejections ?? null,
  };

  if (options.runs !== false && nodes.length <= 24) {
    const { runs, truncated } = enumerateRuns(skeleton);
    const runLengths = runs.map((run) => run.lengthM).sort((a, b) => a - b);
    descriptor.runs = {
      count: runs.length,
      truncated,
      shortestM: round(runLengths[0] ?? 0, 1),
      medianM: round(quantile(runLengths, 0.5), 1),
      longestM: round(runLengths.at(-1) ?? 0, 1),
      spread: round((runLengths.at(-1) ?? 0) - (runLengths[0] ?? 0), 1),
    };
  }
  return descriptor;
}

/**
 * Descriptors that need the built world: resource scale, landmark spacing and
 * the real collision clearance measured against the generated geometry.
 */
export function describeWorld(world, skeletonDescriptor, options = {}) {
  const landmarks = world.landmarks ?? [];
  const spacing = [];
  for (let i = 0; i < landmarks.length; i++) {
    let best = Infinity;
    for (let j = 0; j < landmarks.length; j++) {
      if (i === j) continue;
      const a = landmarks[i].p, b = landmarks[j].p;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d < best) best = d;
    }
    if (best < Infinity) spacing.push(best);
  }
  return {
    ...skeletonDescriptor,
    worldId: world.id,
    theme: world.theme,
    resources: {
      triangles: world.stats?.triangles ?? 0,
      collisionTriangles: world.stats?.collisionTriangles ?? 0,
      visualTriangles: world.stats?.visualTriangles ?? 0,
      bytes: world.stats?.bytes ?? 0,
      routes: world.routes?.length ?? 0,
      anchors: world.anchors?.length ?? 0,
    },
    landmarks: {
      count: landmarks.length,
      nearestSpacingM: {
        min: round(spacing.length ? Math.min(...spacing) : 0, 1),
        p50: round(quantile(spacing, 0.5), 1),
        max: round(spacing.length ? Math.max(...spacing) : 0, 1),
      },
    },
    clearance: world.clearance ?? null,
    hostProfile: options.hostProfile ?? null,
  };
}

/** Distance-weighted mean and spread of a per-station series. */
export function stationProfile(points, values) {
  const marks = cumulative(points);
  let total = 0, weighted = 0;
  for (let i = 1; i < points.length; i++) {
    const span = marks[i] - marks[i - 1];
    total += span;
    weighted += span * (values[i] + values[i - 1]) / 2;
  }
  return { mean: total > 0 ? weighted / total : 0, lengthM: total };
}
