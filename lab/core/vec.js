// Plain-array vector helpers. The lab core stays independent of three.js so
// skeleton search and screening can run thousands of seeds without a renderer.
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a) => Math.sqrt(dot(a, a));
export const dist = (a, b) => Math.sqrt(
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2,
);
export const norm = (a) => {
  const l = len(a);
  return l > 1e-12 ? scale(a, 1 / l) : [0, 0, 0];
};
export const lerp = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
// Rotate v around unit axis k by angle (Rodrigues). Callers round the result
// before it reaches a serialized field.
export const rotate = (v, k, angle) => {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot(k, v);
  const x = cross(k, v);
  return [
    v[0] * c + x[0] * s + k[0] * d * (1 - c),
    v[1] * c + x[1] * s + k[1] * d * (1 - c),
    v[2] * c + x[2] * s + k[2] * d * (1 - c),
  ];
};
export const boundsOf = (points) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) {
    if (p[i] < min[i]) min[i] = p[i];
    if (p[i] > max[i]) max[i] = p[i];
  }
  return { min, max };
};
export const within = (p, bounds, margin = 0) =>
  p.every((v, i) => v >= bounds.min[i] - margin && v <= bounds.max[i] + margin);

// Canonical metre value. Transcendental results may differ in the last
// binary64 place between CPU targets, so every serialized coordinate passes here.
export const metres = (value) => {
  if (!Number.isFinite(value)) throw Error("Non-finite metre value");
  return Math.round(value * 1e6) / 1e6 || 0;
};
export const canonical = (p) => p.map(metres);
