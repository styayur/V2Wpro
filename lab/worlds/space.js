// Route field: spatial queries over every flight route in a world. The world
// builder uses it to keep generated geometry away from the corridors, which is
// what makes "generate the routes first, then the world" a constraint rather
// than a slogan.
import { dist } from "../core/vec.js";

const key = (i, j, k) => i + "," + j + "," + k;

export function pointSegment(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const denominator = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = denominator > 1e-12
    ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / denominator))
    : 0;
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}

export class RouteField {
  /** @param {{id: string, points: number[][]}[]} routes */
  constructor(routes, cell = 40) {
    this.cell = cell;
    this.routes = routes;
    this.cells = new Map();
    for (const route of routes) {
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1], b = route.points[i];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        const k = key(Math.floor(mid[0] / cell), Math.floor(mid[1] / cell), Math.floor(mid[2] / cell));
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push({ id: route.id, a, b });
      }
    }
  }

  /** Route segments in the cells within `radius` of a point. */
  segments(p, radius, exclude) {
    const c = [0, 1, 2].map((i) => Math.floor(p[i] / this.cell));
    const reach = Math.max(1, Math.ceil(radius / this.cell));
    const out = [];
    for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) {
      const bucket = this.cells.get(key(c[0] + dx, c[1] + dy, c[2] + dz));
      if (!bucket) continue;
      for (const segment of bucket) if (segment.id !== exclude) out.push(segment);
    }
    return out;
  }

  /** Distance from a point to the nearest route segment, optionally ignoring one route. */
  distance(p, exclude) {
    let best = Infinity;
    for (const segment of this.segments(p, this.cell, exclude)) {
      const d = pointSegment(p, segment.a, segment.b);
      if (d < best) best = d;
    }
    return best;
  }

  /**
   * Largest lateral extent on each side that keeps a support section clear of
   * every other route. The whole section is sampled, not only its edge: a
   * corridor that passes underneath a sheet is as much of a conflict as one
   * beside it. `allowance` covers the gap between the sampled points and the
   * real surface, so the returned widths still hold between stations.
   */
  widths(frames, { drop, thickness = 0, maxHalf, minHalf = 3, clearance, allowance = 0, exclude, step = 2 }) {
    const limit = clearance + allowance;
    const heights = thickness > 0 ? [0, -thickness] : [0];
    return frames.map((frame) => {
      const candidates = this.segments(frame.p, maxHalf + limit + this.cell, exclude);
      const clear = (sign, half) => {
        for (let v = 0; v <= half + 1e-9; v += step) {
          for (const dy of heights) {
            const sample = [
              frame.p[0] + frame.right[0] * sign * v,
              frame.p[1] - drop + dy,
              frame.p[2] + frame.right[2] * sign * v,
            ];
            for (const segment of candidates) {
              if (pointSegment(sample, segment.a, segment.b) < limit) return false;
            }
          }
        }
        return true;
      };
      const side = (sign) => {
        if (clear(sign, maxHalf)) return maxHalf;
        let lo = 0, hi = maxHalf;
        while (hi - lo > step / 2) {
          const mid = (lo + hi) / 2;
          if (clear(sign, mid)) lo = mid; else hi = mid;
        }
        return Math.max(minHalf, lo);
      };
      return [side(-1), side(1)];
    });
  }

  /** True when a point is clear of every route by at least `clearance`. */
  free(p, clearance, exclude) {
    return this.distance(p, exclude) >= clearance;
  }

  /**
   * Distance from the nearest route to an upright cylinder, which is how the
   * builder models pylons, spires and plazas. Routes are sampled every `step`
   * metres, so the caller adds half a step to the clearance it demands.
   */
  discDistance(centre, radius, top, bottom, exclude, step = 1) {
    let best = Infinity;
    for (const route of this.routes) {
      if (route.id === exclude) continue;
      const points = route.points;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const samples = Math.max(1, Math.ceil(length / step));
        for (let j = 0; j <= samples; j++) {
          const t = j / samples;
          const d = pointCylinder(
            [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
            centre, radius, top, bottom,
          );
          if (d < best) best = d;
        }
      }
    }
    return best;
  }

  /** Distance to the nearest route of any id. */
  nearest(p) {
    return this.distance(p, undefined);
  }
}

function pointCylinder(p, centre, radius, top, bottom) {
  const radial = Math.max(Math.hypot(p[0] - centre[0], p[2] - centre[2]) - radius, 0);
  const vertical = Math.max(p[1] > top ? p[1] - top : bottom - p[1], 0);
  return Math.hypot(radial, vertical);
}

export { dist };
