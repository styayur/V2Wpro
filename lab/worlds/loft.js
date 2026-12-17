// Geometry helpers for the lab world builders. Everything here works on plain
// arrays and returns three.js BufferGeometry so the shipped GLB writer and the
// mesh clearance index can consume the result unchanged.
import { BufferGeometry, Float32BufferAttribute } from "three";
import { cross, dot, len, metres, norm, sub } from "../core/vec.js";

const UP = [0, 1, 0];

// Horizontal right vector of a route tangent. Sections are laid out in the
// plane spanned by this vector and world up, so a support built at a fixed
// vertical offset is exactly that far below the route at every station.
export function rightOf(tangent) {
  const right = cross(UP, tangent);
  const length = len(right);
  return length > 1e-9 ? right.map((v) => v / length) : [1, 0, 0];
}

export function stationFrames(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const tangent = norm(sub(b, a));
    out.push({ p: points[i], t: tangent, right: rightOf(tangent) });
  }
  return out;
}

export function geometry(positions, indices) {
  const g = new BufferGeometry();
  // Canonical metre values before the float32 narrowing, so two CPU targets
  // produce the same vertices and therefore the same GLB bytes.
  g.setAttribute("position", new Float32BufferAttribute(Array.from(positions, metres), 3));
  g.setIndex(indices);
  return g;
}

// Signed volume of a closed triangle mesh. Used to orient lofts outward
// without depending on a hand-written winding convention.
function signedVolume(positions, indices) {
  let total = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    total += dot(
      [positions[a], positions[a + 1], positions[a + 2]],
      cross([positions[b], positions[b + 1], positions[b + 2]], [positions[c], positions[c + 1], positions[c + 2]]),
    );
  }
  return total / 6;
}

/** Closed loft through rings of equal vertex count, with fan caps. */
export function loft(rings, omit = () => false) {
  const n = rings[0].length, positions = [], indices = [];
  for (const ring of rings) for (const p of ring) positions.push(p[0], p[1], p[2]);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      if (omit(i, k)) continue;
      const a = i * n + k, b = i * n + ((k + 1) % n), c = a + n, d = b + n;
      indices.push(a, b, c, b, d, c);
    }
  }
  const last = (rings.length - 1) * n;
  for (let k = 1; k < n - 1; k++) {
    indices.push(0, k + 1, k);
    indices.push(last, last + k, last + k + 1);
  }
  if (signedVolume(positions, indices) < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const swap = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = swap;
    }
  }
  return geometry(positions, indices);
}

/**
 * Support ribbon whose centre line is a vertex line of the mesh. The route
 * runs exactly `drop` metres above that line, so a vertical ray from any point
 * of the route chord lands on the surface at exactly `drop`.
 */
export function supportRibbon(frames, widths, { drop, thickness, offset = 0 }) {
  const positions = [], indices = [];
  const push = (p) => { positions.push(p[0], p[1], p[2]); return positions.length / 3 - 1; };
  const rows = frames.map((frame, i) => {
    const { p, right } = frame;
    const at = (u, v) => [p[0] + right[0] * u, p[1] + v, p[2] + right[2] * u];
    const [left, rightWidth] = widths[i];
    return {
      lt: push(at(-left, -drop - offset)), ct: push(at(0, -drop - offset)), rt: push(at(rightWidth, -drop - offset)),
      lb: push(at(-left, -drop - thickness - offset)), cb: push(at(0, -drop - thickness - offset)),
      rb: push(at(rightWidth, -drop - thickness - offset)),
    };
  });
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    // Top face keeps the centre line as a mesh edge.
    indices.push(a.lt, a.ct, b.ct, a.lt, b.ct, b.lt, a.ct, a.rt, b.rt, a.ct, b.rt, b.ct);
    indices.push(a.lb, b.cb, a.cb, a.lb, b.lb, b.cb, a.cb, b.rb, a.rb, a.cb, b.cb, b.rb);
    indices.push(a.lt, b.lt, b.lb, a.lt, b.lb, a.lb);
    indices.push(a.rt, a.rb, b.rb, a.rt, b.rb, b.rt);
  }
  const first = rows[0], lastRow = rows.at(-1);
  indices.push(first.lt, first.lb, first.cb, first.lt, first.cb, first.ct, first.ct, first.cb, first.rb, first.ct, first.rb, first.rt);
  indices.push(lastRow.lt, lastRow.ct, lastRow.cb, lastRow.lt, lastRow.cb, lastRow.lb, lastRow.ct, lastRow.rt, lastRow.rb, lastRow.ct, lastRow.rb, lastRow.cb);
  if (signedVolume(positions, indices) < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const swap = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = swap;
    }
  }
  return geometry(positions, indices);
}

/** Planar UVs from the dominant normal axis, for untextured-but-tiled looks. */
export function skin(source, tile = 18) {
  const g = source.index ? source.toNonIndexed() : source.clone();
  g.computeVertexNormals();
  const { normal, position } = g.attributes, uv = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
    uv.push((nx > nz && nx > ny ? z : x) / tile, (ny > nx && ny > nz ? z : y) / tile);
  }
  return g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
}

export function triangleCount(g) {
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}
