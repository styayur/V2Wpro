// Lab world assembly: a flight skeleton plus a surface theme. The theme only
// ever receives the skeleton and the route field, so a new theme can be
// compared against the same routes.
import { STOCK_LIMITS } from "../core/envelope.js";
import { makeSkeleton } from "../core/methods.js";
import { canonical } from "../core/vec.js";
import { triangleCount } from "./loft.js";
import { silkTheme } from "./silk.js";
import { RouteField } from "./space.js";

import { subterra, islands } from "./terrains.js";
export const THEMES = Object.fromEntries([silkTheme,subterra,islands].map(t=>[t.id,t]));

export function skeletonRoutes(skeleton) {
  return skeleton.edges.map((edge, i) => ({ id: "e" + i, points: edge.points }));
}

// Themes derive placement from trigonometric values, so every serialized
// coordinate passes through the canonical metre rounding before it leaves the
// builder. Skeleton points are already canonical.
function canonicalWorld(built) {
  return {
    ...built,
    routes: built.routes.map((route) => ({ ...route, points: route.points.map(canonical) })),
    anchors: built.anchors.map((anchor) => ({ ...anchor, position: canonical(anchor.position) })),
    buildings: built.buildings.map((building) => ({ ...building, position: canonical(building.position) })),
    landmarks: (built.landmarks ?? []).map((landmark) => ({ ...landmark, p: canonical(landmark.p) })),
    spawn: { position: canonical(built.spawn.position), toward: canonical(built.spawn.toward) },
  };
}

export function buildWorld(skeleton, themeId = silkTheme.id, options = {}) {
  const theme = THEMES[themeId];
  if (!theme) throw Error("Unknown lab theme: " + themeId);
  const limits = options.limits ?? STOCK_LIMITS;
  const field = new RouteField(skeletonRoutes(skeleton));
  const built = canonicalWorld(theme.build(skeleton, { limits, field, seed: skeleton.seed }));
  const visualTriangles = built.skins.reduce((sum, part) => sum + triangleCount(part.geometry), 0);
  const collisionTriangles = built.solids.reduce((sum, part) => sum + triangleCount(part.geometry), 0);
  return {
    id: theme.id, theme: theme.id,
    regionId: theme.id,
    name: theme.name,
    seed: skeleton.seed,
    method: skeleton.method,
    skeleton,
    materials: theme.materials,
    ...built,
    stats: { visualTriangles, collisionTriangles, triangles: visualTriangles + collisionTriangles },
  };
}

export function generateWorld(seed, options = {}) {
  const { theme = silkTheme.id, method = THEMES[theme]?.method ?? "grammar", params = {}, limits } = options;
  const skeleton = makeSkeleton(seed, method, params, limits);
  return buildWorld(skeleton, theme, { limits });
}
