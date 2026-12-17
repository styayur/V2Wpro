// Lab package writer. A lab world is exported as a hybrid-world v1 package so
// the shipped producer verifier and the Skimmer host importer see exactly the
// same shape as a released world. Nothing in src/ is modified: the manifest is
// assembled here and checked by verifyHybridPackage.
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HOST_PROFILE } from "../core/envelope.js";
import { encodeCollision, encodeVisual } from "./glb.js";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const BOUNDS_MARGIN_M = 0.05;
const types = {
  mesh: ["glb", "model/gltf-binary"], collision: ["glb", "model/gltf-binary"],
  motion: ["json", "application/json"], structure: ["json", "application/json"],
  semantic: ["json", "application/json"],
};

// Every file that determines a lab world. The digest of this list is the
// provenance fingerprint carried by each asset.
export const RECIPE_FILES = [
  "lab/core/rng.js", "lab/core/vec.js", "lab/core/curve.js", "lab/core/envelope.js",
  "lab/core/skeleton.js", "lab/core/methods.js", "lab/core/archive.js", "lab/core/descriptors.js",
  "src/glb-writer.js", "lab/worlds/loft.js", "lab/worlds/space.js",
  "lab/worlds/silk.js", "lab/worlds/terrains.js", "lab/worlds/index.js", "lab/export/glb.js", "lab/export/package.js",
];

export async function recipeDigest(files = RECIPE_FILES) {
  const code = await Promise.all(files.map(async (name) => [
    name, (await readFile(path.join(repoRoot, name), "utf8")).replaceAll("\r\n", "\n"),
  ]));
  return { digest: hash(JSON.stringify(code)), files };
}

const outward = (box) => ({ min: box.min.map(Math.floor), max: box.max.map(Math.ceil) });
const json = (value) => Buffer.from(JSON.stringify(value) + "\n");

/** Host import limits are stricter than the producer verifier. */
export function checkHostProfile(world) {
  const problems = [];
  const routes = world.routes ?? [];
  if (routes.length < 1 || routes.length > HOST_PROFILE.maxRoutes) problems.push(`routes ${routes.length}`);
  for (const route of routes) {
    if (route.points.length < HOST_PROFILE.minRoutePoints || route.points.length > HOST_PROFILE.maxRoutePoints) {
      problems.push(`route ${route.id} has ${route.points.length} points`);
    }
  }
  if ((world.anchors?.length ?? 0) > HOST_PROFILE.maxAnchors) problems.push(`anchors ${world.anchors.length}`);
  if ((world.buildings?.length ?? 0) > HOST_PROFILE.maxBuildingsPerDistrict) problems.push(`buildings ${world.buildings.length}`);
  for (const p of [...routes.flatMap((route) => route.points), ...(world.anchors ?? []).map((a) => a.position)]) {
    if (p.some((n) => Math.abs(n) > HOST_PROFILE.maxCoordinateM)) { problems.push("coordinate outside host range"); break; }
  }
  return problems;
}

/** Build the manifest and resources for a lab world. */
export async function compileLabPackage(world, { worldId = world.id, worldVersion = "0.1.0", generator = "V2Wpro Morphogenesis Lab" } = {}) {
  const visual = encodeVisual(world.skins, world.materials, generator);
  const physical = encodeCollision(world.solids, world.anchors, generator);
  const collisionId = world.id + "-collision";
  // Declared bounds must cover the packed GLB, and anchors are checked against
  // the declared box. GLB accessors are float32, so a point that is an exact
  // extremum of the mesh can land one float32 step outside the reported box;
  // the declared box therefore carries a small outward margin.
  const declared = (box) => ({
    min: box.min.map((v) => v - BOUNDS_MARGIN_M),
    max: box.max.map((v) => v + BOUNDS_MARGIN_M),
  });
  const collisionBounds = declared(physical.bounds);
  const data = (value) => ({ bytes: json(value), bounds: collisionBounds });
  const resources = [
    { id: world.id + "-mesh", role: "mesh", ...visual, bounds: declared(visual.bounds) },
    { id: collisionId, role: "collision", ...physical, bounds: collisionBounds },
    { id: world.id + "-motion", role: "motion", ...data({ format: "v2w-static-routes", version: 1, routes: world.routes }) },
    { id: world.id + "-semantics", role: "semantic", ...data({ format: "v2w-city-semantics", version: 1, anchors: world.anchors }) },
    { id: world.id + "-structure", role: "structure", ...data({
      format: "v2w-urban-structure", version: 1,
      districts: [{ id: world.regionId, name: world.name, buildings: world.buildings }],
    }) },
  ];
  const { digest } = await recipeDigest();
  const source = "V2Wpro/lab/morphogenesis@sha256:" + digest;
  const within = (point, box) => point.every((v, i) => v >= box.min[i] && v <= box.max[i]);
  for (const anchor of world.anchors) {
    if (!within(anchor.position, collisionBounds)) {
      throw Error(`Anchor ${anchor.id} at ${anchor.position.map((v) => v.toFixed(2))} is outside the collision bounds`);
    }
  }
  for (const building of world.buildings) {
    if (!within(building.position, collisionBounds)) {
      throw Error(`Building ${building.id} is outside the collision bounds`);
    }
  }
  const assets = resources.map(({ id, role, bytes, bounds }) => {
    const [ext, mimeType] = types[role], sha256 = hash(bytes);
    return {
      id, role, uri: "assets/" + sha256 + "." + ext, sha256, byteLength: bytes.length, mimeType,
      required: true, bounds, transform: identity, source, license: "MIT",
      dependencies: ["motion", "semantic"].includes(role) ? [collisionId] : [], lod: 0, geometricError: 0,
    };
  });
  const bounds = {
    min: [0, 1, 2].map((i) => Math.min(...assets.map((a) => a.bounds.min[i]))),
    max: [0, 1, 2].map((i) => Math.max(...assets.map((a) => a.bounds.max[i]))),
  };
  const chunk = world.regionId + "-base";
  const manifest = {
    format: "v2w-hybrid-world", version: 1, worldId, worldVersion, seed: world.seed,
    generator: { name: generator, version: worldVersion },
    coordinateFrame: { units: "meters", up: "Y", handedness: "right" },
    spawn: world.spawn,
    regions: [{ id: world.regionId, bounds, chunks: [chunk] }],
    chunks: [{ id: chunk, regionId: world.regionId, bounds, assetIds: assets.map((a) => a.id), lod: 0, geometricError: 0 }],
    assets,
    motion: { profile: "stock", required: ["static-surface"] },
  };
  const hostProblems=checkHostProfile(world);
  if (assets.some(a=>a.byteLength>HOST_PROFILE.maxAssetBytes)) hostProblems.push("asset size");
  if (assets.reduce((n,a)=>n+a.byteLength,0)>HOST_PROFILE.maxPackageBytes) hostProblems.push("package size");
  return { manifest, assets, resources, hostProblems, provenance: { source, digest } };
}

/** Write a lab package and validate it with the shipped producer verifier. */
export async function exportLabPackage(world, directory, options = {}) {
  const { verifyHybridPackage } = await import("../../src/hybrid-world.js");
  const { manifest, assets, resources, hostProblems, provenance } = await compileLabPackage(world, options);
  const output = path.resolve(directory);
  await mkdir(path.dirname(output), { recursive: true });
  if (await lstat(output).catch(() => null)) throw Error("Package destination already exists");
  const staging = await mkdtemp(output + ".staging-");
  try {
    await mkdir(path.join(staging, "assets"));
    for (const [i, asset] of assets.entries()) {
      await writeFile(path.join(staging, asset.uri), resources[i].bytes, { flag: "wx" });
    }
    await writeFile(path.join(staging, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
    const report = await verifyHybridPackage(staging);
    await rename(staging, output);
    await writeFile(output + ".recipe.json", JSON.stringify({
      worldId: manifest.worldId, seed: world.seed, theme: world.id, method: world.skeleton.method,
      params: world.skeleton.params, provenance, hostProblems,
    }, null, 2) + "\n");
    return { ...report, hostProblems, provenance, bounds: outward({ min: manifest.regions[0].bounds.min, max: manifest.regions[0].bounds.max }) };
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
