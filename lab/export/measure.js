// Lab geometry qualification. Independent readback of an exported package:
// every route chord is tested against every solid, and the named support is
// probed from above along the whole route. This is a geometry check, not a
// motion qualification: it says nothing about how the aircraft flies.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DoubleSide, Raycaster, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { collisionIndex } from "../../src/mesh-clearance.js";
import { STOCK_LIMITS } from "../core/envelope.js";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * @param {string} directory exported lab package
 * @param {{hull?: number, drop?: number, tolerance?: number}} options
 */
export async function measureLabPackage(directory, options = {}) {
  const limits = options.limits ?? STOCK_LIMITS;
  const hull = options.hull ?? 3.2;
  const drop = options.drop ?? limits.supportDropM;
  const designClearance = options.designClearance ?? limits.obstacleClearanceM;
  const tolerance = options.tolerance ?? 0.05;
  const file = path.join(directory, "manifest.json");
  const manifestBytes = await readFile(file);
  const manifest = JSON.parse(manifestBytes);
  async function resource(role) {
    const asset = manifest.assets.find((a) => a.role === role);
    const bytes = await readFile(path.join(directory, asset.uri));
    if (sha(bytes) !== asset.sha256) throw Error("Asset changed during readback: " + asset.id);
    return bytes;
  }
  const glb = await resource("collision");
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), "");
  scene.updateMatrixWorld(true);
  const solids = [], supports = new Map(), problems = [], warnings = [];
  const owner = new Map();
  scene.traverse((node) => {
    if (!node.isMesh) return;
    const { surfaceId, skimmerRole, collisionOnly } = node.userData;
    if (collisionOnly !== true || node.name !== surfaceId) problems.push("Invalid surface ownership: " + node.name);
    node.material.side = DoubleSide;
    const collision = node.geometry.clone().applyMatrix4(node.matrixWorld);
    solids.push({ collision });
    owner.set(collision, surfaceId);
    if (skimmerRole === "SURFACE") supports.set(surfaceId, node);
  });
  const index = collisionIndex(solids), down = new Vector3(0, -1, 0);
  const named = new Map(solids.map((solid) => [solid.collision, collisionIndex([solid])]));
  const spawn = manifest.spawn.position;
  const spawnClearanceM = index.distance(spawn, spawn, 30);
  if (!(spawnClearanceM > hull)) problems.push(`Unsafe entrance: ${spawnClearanceM.toFixed(3)} m`);

  const { routes } = JSON.parse(await resource("motion"));
  const measurements = routes.map(({ id, surfaceId, points }) => {
    const support = supports.get(surfaceId);
    if (!support) { problems.push(`Route ${id} has no support surface`); return { id, surfaceId, missing: true }; }
    let minimumClearanceM = Infinity, worstChord = -1, worstSolid = null, lengthM = 0, supportSamples = 0, maxSupportErrorM = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const clearance = index.distance(a, b, 30);
      if (clearance < minimumClearanceM) {
        minimumClearanceM = clearance;
        worstChord = i - 1;
        worstSolid = null;
        for (const [geometry, single] of named) {
          if (single.distance(a, b, 30) <= clearance + 1e-9) { worstSolid = owner.get(geometry); break; }
        }
      }
      if (!(clearance > hull)) problems.push(`Hull intersects ${id} chord ${i - 1}: ${clearance.toFixed(3)} m`);
      if (clearance < designClearance) warnings.push(`Route ${id} chord ${i - 1} clears by ${clearance.toFixed(3)} m (design ${designClearance.toFixed(3)})`);
      const start = new Vector3(...a), end = new Vector3(...b);
      const length = start.distanceTo(end);
      const steps = Math.max(1, Math.ceil(length / 2.5));
      lengthM += length;
      for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
        const p = start.clone().lerp(end, j / steps);
        const [hit] = new Raycaster(p, down, 0, drop + 4).intersectObject(support, false);
        if (!hit) { problems.push(`No support beneath ${id} chord ${i - 1}`); continue; }
        const error = Math.abs(hit.distance - drop);
        if (error > maxSupportErrorM) maxSupportErrorM = error;
        if (error > tolerance) problems.push(`Support off by ${error.toFixed(3)} m on ${id} chord ${i - 1}`);
        if (!(hit.face.normal.y > 0.9)) problems.push(`Support faces away on ${id} chord ${i - 1}`);
        supportSamples++;
      }
    }
    return {
      id, surfaceId, lengthM, chords: points.length - 1, supportSamples,
      minimumClearanceM, spareHullClearanceM: minimumClearanceM - hull, worstChord, worstSolid, maxSupportErrorM,
    };
  });

  return {
    kind: "lab-geometry-qualification",
    manifestSha256: sha(manifestBytes),
    worldId: manifest.worldId,
    seed: manifest.seed,
    bodyRadiusM: hull,
    supportDropM: drop,
    designClearanceM: designClearance,
    spawnClearanceM,
    surfaces: solids.length,
    routes: measurements,
    problems,
    warnings,
    ok: problems.length === 0,
  };
}
