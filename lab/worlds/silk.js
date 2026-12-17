// Silk Expanse: wide flowing sheets that the aircraft skims. The route runs
// exactly one glide clearance above each sheet; gates, plazas and spires are
// placed only where the route field says the space is free.
import { STOCK_LIMITS } from "../core/envelope.js";
import { rng } from "../core/rng.js";
import { madd, norm, sub } from "../core/vec.js";
import { loft, skin, stationFrames, supportRibbon, triangleCount } from "./loft.js";

// Run the sheet a little past both ends of its route, as far as the route
// field still allows. A blocked extension still leaves the route endpoint
// inside the surface: the support probe starts exactly at that endpoint.
function extendClear(points, amount, field, drop, clearance, routeId) {
  const step = 6, count = Math.max(1, Math.round(amount / step));
  const back = norm(sub(points[0], points[1]));
  const forward = norm(sub(points.at(-1), points.at(-2)));
  const head = [], tail = [];
  for (let i = 1; i <= count; i++) {
    const p = madd(points[0], back, step * i);
    if (!field.free([p[0], p[1] - drop, p[2]], clearance, routeId)) break;
    head.unshift(p);
  }
  for (let i = 1; i <= count; i++) {
    const p = madd(points.at(-1), forward, step * i);
    if (!field.free([p[0], p[1] - drop, p[2]], clearance, routeId)) break;
    tail.push(p);
  }
  if (!head.length) head.unshift(madd(points[0], back, 1.5));
  if (!tail.length) tail.push(madd(points.at(-1), forward, 1.5));
  return [...head, ...points, ...tail];
}

export const silkTheme = {
  id: "silk-expanse",
  name: "Silk Expanse · 丝域",
  materials: {
    silk: { color: "#f3e9df", glow: 0.16, roughness: 0.42 },
    "silk-deep": { color: "#3d4a7a", glow: 0.12, roughness: 0.58 },
    thread: { color: "#ffc35a", glow: 0.85, roughness: 0.35 },
    gate: { color: "#ff5d4a", glow: 0.7, roughness: 0.45 },
    veil: { color: "#bcd4ff", glow: 0.3, roughness: 0.6, blend: true },
    spire: { color: "#8fe3d0", glow: 0.55, roughness: 0.3 },
  },
  build(skeleton, context) {
    const { limits = STOCK_LIMITS, field } = context;
    const r = rng(skeleton.seed, "silk");
    const drop = limits.supportDropM;
    const clearance = limits.obstacleClearanceM;
    const solids = [], skins = [], routes = [], anchors = [], buildings = [], landmarks = [];
    const conflicts = [];

    const routesOf = skeleton.edges.map((edge, i) => ({
      id: "e" + i, edge, points: edge.points.map((p) => [p[0], p[1], p[2]]),
    }));
    for (const route of routesOf) routes.push({ id: route.id, surfaceId: "ribbon-" + route.id, points: route.points });

    // Support sheets. Each sheet runs a little past both ends of its route so
    // the first and last stations sit inside the surface rather than on its
    // boundary, and so a released aircraft has a run-out.
    for (const [i, route] of routesOf.entries()) {
      const frames = stationFrames(extendClear(route.points, 18, field, drop, clearance, route.id));
      const widths = field.widths(frames, {
        drop, thickness: 1.4, maxHalf: 30, minHalf: 3, clearance, allowance: 3, exclude: route.id,
      });
      const ribbon = supportRibbon(frames, widths, { drop, thickness: 1.4 });
      solids.push({ id: "ribbon-" + route.id, role: "SURFACE", geometry: ribbon });
      skins.push({ material: "silk", geometry: skin(ribbon) });
      // A second, thinner sheet just beneath the first reads as layered silk.
      const under = supportRibbon(frames, widths.map(([l, w]) => [l * 0.82, w * 0.82]),
        { drop: drop + 1.6, thickness: 0.35, offset: 0.02 * (i % 4) });
      skins.push({ material: "silk-deep", geometry: skin(under) });

      anchors.push({ id: "line-" + route.id, kind: "route", position: route.points[Math.floor(route.points.length / 2)], capabilities: ["glide", "guide"] });
      anchors.push({ id: "egress-" + route.id, kind: "escape", position: route.points.at(-1), capabilities: ["release"] });
    }

    // Gates: a pair of pylons the route threads. Skipped wherever the field
    // says another corridor is too close.
    for (const route of routesOf) {
      const frames = stationFrames(route.points);
      let travelled = 0, next = r.range(140, 220);
      for (let i = 1; i < frames.length - 1; i++) {
        travelled += Math.hypot(
          frames[i].p[0] - frames[i - 1].p[0], frames[i].p[1] - frames[i - 1].p[1], frames[i].p[2] - frames[i - 1].p[2]);
        if (travelled < next || travelled > route.edge.stats.lengthM - 90) continue;
        next = travelled + r.range(170, 280);
        const gap = r.range(17, 25), radius = r.range(1.5, 2.3);
        const frame = frames[i];
        const feet = [];
        let ok = true;
        for (const sign of [-1, 1]) {
          const base = [frame.p[0] + frame.right[0] * sign * gap / 2, frame.p[1], frame.p[2] + frame.right[2] * sign * gap / 2];
          const top = [base[0], base[1] + 34 + r.range(0, 18), base[2]];
          const bottom = [base[0], base[1] - 44, base[2]];
          // The pylon is a tall column, so it is tested as a whole: a corridor
          // crossing it at mid-height is as much of a conflict as one at its foot.
          if (field.discDistance(base, radius * 1.25, top[1], bottom[1], route.id) < clearance + 0.5) { ok = false; break; }
          feet.push({ base, top, bottom });
        }
        if (!ok) continue;
        feet.forEach(({ base, top, bottom }, k) => {
          const id = "gate-" + route.id + "-" + i + "-" + k;
          const column = loft([
            ring(bottom, radius * 1.25), ring([bottom[0], bottom[1] + 3, bottom[2]], radius * 1.05),
            ring([top[0], top[1] - 3, top[2]], radius * 0.9), ring(top, radius * 0.55),
          ]);
          solids.push({ id, role: "OBSTACLE", geometry: column });
          skins.push({ material: "gate", geometry: skin(column) });
        });
        // A luminous thread across the gate marks the opening without blocking it.
        const [a, b] = feet.map((foot) => foot.top);
        const thread = loft([
          ring([a[0], a[1] + 3, a[2]], 0.5), ring([b[0], b[1] + 3, b[2]], 0.5),
        ]);
        skins.push({ material: "thread", geometry: skin(thread) });
      }
    }

    // Plazas at junctions: room to turn around, sized down until they clear
    // every corridor that passes nearby. The disc sits one glide clearance
    // below its own junction, so the check is an exact solid-to-route
    // distance rather than a sample of the top face.
    skeleton.nodes.forEach((node, index) => {
      if (node.degree < 2) return;
      const centre = [node.p[0], node.p[1] - drop, node.p[2]];
      let radius = 0;
      for (let candidate = 46; candidate >= 16; candidate -= 6) {
        if (field.discDistance(centre, candidate, centre[1] - 0.05, centre[1] - 1.6) >= clearance + 0.5) {
          radius = candidate;
          break;
        }
      }
      if (radius < 16) return;
      const plaza = loft([discRing(centre, radius, -0.05), discRing(centre, radius * 0.94, -1.6)]);
      solids.push({ id: "plaza-n" + index, role: "SURFACE", geometry: plaza });
      skins.push({ material: "silk", geometry: skin(plaza) });
      anchors.push({ id: "plaza-n" + index, kind: "socket", position: centre, capabilities: ["scout", "guide"] });
    });

    // Spires mark the pockets and terminals: somewhere to fly toward.
    skeleton.nodes.forEach((node, index) => {
      if (node.degree > 1) return;
      for (let attempt = 0; attempt < 6; attempt++) {
        const angle = r.range(0, Math.PI * 2), reach = r.range(26, 44);
        const base = [node.p[0] + Math.cos(angle) * reach, node.p[1] - 30, node.p[2] + Math.sin(angle) * reach];
        const top = [base[0], node.p[1] + r.range(30, 70), base[2]];
        const radius = r.range(3, 5.5);
        if (field.discDistance(base, radius * 1.3, top[1], base[1]) < clearance + 0.5) continue;
        const spire = loft([
          ring(base, radius * 1.3), ring([base[0], base[1] + 12, base[2]], radius),
          ring([top[0], top[1] - 14, top[2]], radius * 0.7), ring(top, radius * 0.18),
        ]);
        const id = "spire-n" + index;
        solids.push({ id, role: "OBSTACLE", geometry: spire });
        skins.push({ material: "spire", geometry: skin(spire) });
        const apex = [top[0], top[1], top[2]];
        // The anchor and the building sit inside the spire rather than on its
        // apex: a point that is an extremum of the collision mesh can fall one
        // float32 step outside the reported bounds.
        const crown = [top[0], top[1] - 2, top[2]];
        landmarks.push({ id, kind: "spire", p: apex });
        anchors.push({ id, kind: "landmark", position: crown, capabilities: ["observe", "guide"] });
        buildings.push({ id, kind: "spire", position: crown });
        break;
      }
    });

    // Summit lantern. Route anchors ride the route line itself, six metres
    // above the sheets, and the package protocol requires every anchor to lie
    // inside the collision bounds, so the world always carries one solid above
    // its highest route point.
    const summit = routesOf.flatMap((route) => route.points).reduce((best, p) => (p[1] > best[1] ? p : best));
    const lanternBase = [summit[0], summit[1] + 70, summit[2]];
    const lanternTop = [lanternBase[0], lanternBase[1] + 18, lanternBase[2]];
    const lantern = loft([
      ring(lanternBase, 0.9), ring([lanternBase[0], lanternBase[1] + 4, lanternBase[2]], 4.2),
      ring([lanternTop[0], lanternTop[1] - 5, lanternTop[2]], 3.4), ring(lanternTop, 0.5),
    ]);
    solids.push({ id: "summit-lantern", role: "OBSTACLE", geometry: lantern });
    skins.push({ material: "thread", geometry: skin(lantern) });
    landmarks.push({ id: "summit-lantern", kind: "lantern", p: lanternTop });
    anchors.push({
      id: "summit-lantern", kind: "landmark",
      position: [lanternBase[0], lanternBase[1] + 9, lanternBase[2]], capabilities: ["observe", "guide"],
    });
    // The structure table may not be empty, so the lantern also counts as the
    // world's tallest building even when every node is a junction.
    buildings.push({ id: "summit-lantern", kind: "lantern", position: [lanternBase[0], lanternBase[1] + 9, lanternBase[2]] });

    const entry = skeleton.nodes[0];
    const first = routesOf[0];
    anchors.push({ id: "entrance", kind: "surface", position: [entry.p[0], entry.p[1] - drop, entry.p[2]], capabilities: ["glide", "guide"] });
    const spawn = { position: [entry.p[0], entry.p[1] + 4, entry.p[2]], toward: first.points[Math.min(12, first.points.length - 1)] };

    return { solids, skins, routes, anchors, buildings, landmarks, spawn, conflicts };
  },
};

function ring(centre, radius, sides = 8) {
  const out = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    out.push([centre[0] + Math.cos(a) * radius, centre[1], centre[2] + Math.sin(a) * radius]);
  }
  return out;
}

function discRing(centre, radius, y, sides = 24) {
  return ring([centre[0], centre[1] + y, centre[2]], radius, sides);
}

export { triangleCount };
