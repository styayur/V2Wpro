import { add, cross, dist, dot, len, madd, norm, scale, sub } from "./vec.js";

export function polylineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return total;
}

export function cumulative(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + dist(points[i - 1], points[i]));
  return out;
}

export function pointAtDistance(points, target, cumulative = cumulative(points)) {
  if (target <= 0) return points[0].slice();
  const total = cumulative.at(-1);
  if (target >= total) return points.at(-1).slice();
  let low = 0, high = cumulative.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (cumulative[mid] <= target) low = mid; else high = mid;
  }
  const span = cumulative[high] - cumulative[low];
  const t = span > 0 ? (target - cumulative[low]) / span : 0;
  return [
    points[low][0] + (points[high][0] - points[low][0]) * t,
    points[low][1] + (points[high][1] - points[low][1]) * t,
    points[low][2] + (points[high][2] - points[low][2]) * t,
  ];
}

// Uniform Catmull-Rom through the control points, then arc-length resampling.
export function spline(control, spacing) {
  if (control.length < 2) throw Error("A spline needs at least two control points");
  const dense = [];
  const at = (i) => control[Math.max(0, Math.min(control.length - 1, i))];
  for (let i = 0; i < control.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const steps = Math.max(4, Math.ceil(dist(p1, p2) / Math.max(1, spacing / 4)));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      dense.push([0, 1, 2].map((axis) => 0.5 * (
        2 * p1[axis] +
        (-p0[axis] + p2[axis]) * t +
        (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t2 +
        (-p0[axis] + 3 * p1[axis] - 3 * p2[axis] + p3[axis]) * t3
      )));
    }
  }
  dense.push(control.at(-1).slice());
  return resample(dense, spacing);
}

export function resample(points, spacing) {
  const marks = cumulative(points), total = marks.at(-1);
  if (total <= 0) return [points[0].slice()];
  const count = Math.max(1, Math.round(total / spacing));
  const out = [];
  for (let i = 0; i <= count; i++) out.push(pointAtDistance(points, (total * i) / count, marks));
  return out;
}

export function tangents(points) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const t = norm(sub(b, a));
    return len(t) ? t : [0, 0, -1];
  });
}

// Parallel-transported frames. right = up x tangent, up = tangent x right,
// matching the convention used by the existing parametric sweeps.
export function frames(points, upHint = [0, 1, 0]) {
  const ts = tangents(points), out = [];
  let up = norm(madd(upHint, ts[0], -dot(upHint, ts[0])));
  if (!len(up)) up = norm(cross(ts[0], [1, 0, 0]));
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i];
    if (i > 0) {
      const axis = cross(ts[i - 1], t), sin = len(axis), cos = dot(ts[i - 1], t);
      if (sin > 1e-12) {
        const angle = Math.atan2(sin, cos);
        const k = scale(axis, 1 / sin);
        const c = Math.cos(angle), s = Math.sin(angle), d = dot(k, up);
        const x = cross(k, up);
        up = [
          up[0] * c + x[0] * s + k[0] * d * (1 - c),
          up[1] * c + x[1] * s + k[1] * d * (1 - c),
          up[2] * c + x[2] * s + k[2] * d * (1 - c),
        ];
      }
      up = norm(madd(up, t, -dot(up, t)));
    }
    const right = norm(cross(up, t));
    out.push({ t, right, up: norm(cross(t, right)) });
  }
  return out;
}

// Discrete curvature from the circumscribed circle of three points.
export function curvature(points, window = 1) {
  const n = points.length, out = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - window)], b = points[i], c = points[Math.min(n - 1, i + window)];
    const ab = sub(b, a), bc = sub(c, b), ac = sub(c, a);
    const la = len(ab), lb = len(bc), lc = len(ac);
    const area2 = len(cross(ab, bc));
    out[i] = la * lb * lc > 1e-9 ? (2 * area2) / (la * lb * lc) : 0;
  }
  return out;
}

export function quantile(values, q) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * q, low = Math.floor(position), high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

export function curveStats(points, window = 2) {
  const k = curvature(points, window), marks = cumulative(points);
  return {
    lengthM: marks.at(-1),
    stations: points.length,
    curvatureMax: Math.max(...k),
    curvatureP50: quantile(k, 0.5),
    curvatureP90: quantile(k, 0.9),
    minTurnRadiusM: k.length ? 1 / Math.max(...k, 1e-9) : Infinity,
    climbM: points.at(-1)[1] - points[0][1],
    maxSlope: Math.max(...points.map((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const run = Math.hypot(b[0] - a[0], b[2] - a[2]);
      return run > 1e-6 ? Math.abs(b[1] - a[1]) / run : 0;
    })),
  };
}

export { add, madd, scale };
