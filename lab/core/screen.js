// Seed screening. Three separate questions, kept apart on purpose:
//   1. generator validity  - did the skeleton satisfy its own constraints;
//   2. duplication         - did two seeds produce the same shape of world;
//   3. screening heuristics - is the world worth spending a measurement on.
// The third is a proxy. It filters work, it does not rank worlds for people.
import { STOCK_LIMITS } from "./envelope.js";
import { validateSkeleton } from "./skeleton.js";

// Two seeds that share this fingerprint produced the same shape of graph:
// same size, same degree sequence, same mix of productions.
export function structuralFingerprint(skeleton) {
  const degrees = skeleton.nodes.map((node) => node.degree ?? 0).sort().join("");
  const kinds = skeleton.edges.map((edge) => edge.kind).sort().join(",");
  return [skeleton.edges.length, skeleton.nodes.length, degrees, kinds].join("|");
}

export const SCREENING_DEFAULTS = Object.freeze({
  minEdges: 7,
  minBranchNodes: 1,
  maxTightFraction: 0.5,
  minHeightRangeM: 20,
});

/**
 * Proxy reasons to send a world to the expensive stage. A world may fail the
 * heuristics and still be worth flying; the record keeps the reasons so the
 * filter can be argued with.
 */
export function screeningReasons(descriptor, thresholds = SCREENING_DEFAULTS) {
  const reasons = [];
  if (!descriptor.connected) reasons.push("disconnected");
  if (descriptor.edges < thresholds.minEdges) reasons.push("too-small");
  if (descriptor.branchNodes < thresholds.minBranchNodes) reasons.push("no-branch");
  if (descriptor.curvature.tightFraction > thresholds.maxTightFraction) reasons.push("tight-curvature");
  if (descriptor.heightRangeM < thresholds.minHeightRangeM) reasons.push("flat");
  return reasons;
}

/**
 * Screen one built world. `descriptor` comes from describeWorld(). `seen` maps
 * fingerprints to the first seed that produced them; pass the same map across
 * a sweep to detect duplicates.
 */
export function screenWorld(world, { descriptor, seen = new Map(), limits = STOCK_LIMITS, thresholds } = {}) {
  const validation = validateSkeleton(world.skeleton, { limits });
  const print = structuralFingerprint(world.skeleton);
  const duplicateOf = seen.get(print) ?? null;
  if (duplicateOf === null) seen.set(print, world.seed);
  const reasons = descriptor ? screeningReasons(descriptor, thresholds) : [];
  return {
    seed: world.seed,
    method: world.skeleton.method,
    generatorOk: validation.ok,
    violations: validation.violations,
    duplicateOf,
    unique: duplicateOf === null,
    reasons,
    passes: validation.ok && duplicateOf === null && reasons.length === 0,
  };
}
