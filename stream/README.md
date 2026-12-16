# V2W Stream 0.7.0-rc.2

Use this MIT module directly in a browser worker or install the stand-alone tarball produced by `npm pack ./stream` at the V2Wpro root. It has no engine or network dependency.

```js
import { generateTile, themes, streamSpawn, size } from 'v2w-stream'
const [theme] = themes
const seed = 16838
const spawn = streamSpawn(theme, seed)
const tile = generateTile(theme, seed, -4, 12)
console.log(spawn, tile.layout, tile.positions.length / 9, size)
```

The v2w-stream/1 recipe takes an unsigned 32-bit seed and signed integer tile indices. Each 220 m square has a local origin at (220x, 0, 220z). Axes are right-handed, Y up. Render the non-indexed triangles double-sided with linear RGB vertex colours. Use the identical vertex data in the collision BVH. The spans address original non-indexed vertex offsets before BVH index permutation. Hints are absolute and optional. The fingerprint summarizes geometry for diagnostics. Use SHA-256 over the package for provenance.

Each macro-region contains a high-clearance basin and two lower lateral exits. Adjacent owners sample common ridge and crossing functions. Independent noise bands modulate height, fan width, chambers and vegetation. Lateral or vertical departures always remain under pilot control. Flight tests must include off-axis trajectories outside the initial basin. The field is open in X and Z, with finite vertical structures, no repeated world tile and no clamped flight boundary. Indices at or above 2^40 in magnitude are rejected to avoid losing precision.

Pair with Jielliuq 0.6.0-rc.1 and Skimmer 0.14.0-rc.2. The original finite lab and hybrid-world v1 asset loaders remain separate.

## 0.7.0-rc.3

The through routes retain their original station, seed and socket conventions.
Subterra now has a weathered surface above an open vault. The initial sinkhole
and a second one two rows north are always open. karstHeights(seed) returns
a sampler in world metres for lighting and distant relief. Use the tile triangles
for actual contact, especially on a well lip where the regular grid is cut.

## 0.7.0-rc.4

Use generateOutlook(theme, seed, x, z) for distant rendering. It decimates
internal stations while preserving terminal profiles. Only generateTile
supplies physical triangles and hints for flight planning.

## 0.7.0-rc.5

Satellite sinkholes vary with the local watershed. Each opening reports
its own centre in the route hints. The two main wells retain the launch
and return corridors.
