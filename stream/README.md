# V2W Stream 0.14.0 · Cosmogenesis

Use `v2w-stream/cosmos` for new coasts. This subpath has no runtime dependencies. Keep the seed, theme, package version and full rules with the recording. The compact `v2w014-` keys only identify worlds with default rules.

```js
import {cosmosTile, cosmosSpawn, cosmosPath, cosmosRules, cosmosEnvelope} from 'v2w-stream/cosmos'
const theme = 'shipyard' // or 'strait', 'highport'
const rules = cosmosRules(theme, {designSpeed: 116, hull: 3.2, reaction: .45})
const tile = cosmosTile(theme, 8131, 0, -1, false, rules)
const spawn = cosmosSpawn(theme, 8131, rules)
const path = cosmosPath(theme, 8131, rules)
console.log(tile.spans, spawn, path(-60), cosmosEnvelope(theme, 8131, rules))
```

Use signed cells of 220 metres, Y up, and a separate sea skin at Y = 0. Add the cell origin to mesh positions. Route coordinates, trace and lots are absolute. Default flight starts at Z = 180 and heads toward decreasing Z. The second shipping lane occupies X = 48 to 64, Y = 0 to 12. Keep host traffic separate from geometric checks. Only resident near packets can supply solid triangles. Curvature and reaction limits size the route and bridge opening. They do not certify arbitrary pilot inputs. For a conservative static inspection use the application SDK's `surveyCoast` with a full project.

海岸生成器独立导出，默认主题有造船湾、琉璃海峡和琥珀山港。记录须保存包版本、主题、种子和完整规则。带自定义规则的世界不能仅凭短键重建。每个区块边长 220 米，位置缓冲相对区块原点，航路与地块为绝对坐标。海面只显示，未加载区域为未知。驾驶和动态船只需宿主另行验证。

## Existing worlds and Tidal

The existing three-entry themes array and v2w-stream/1 entry points remain stable. For catchments and towns import the separate geography contract. The core runs offline without dependencies. The optional flight study uses Three.js 0.187.0. Replay 0.13.0 Tidal recordings with their original Jielliuq 0.10.0 and stream package.

```js
import {geography, geoRules, network, watershed} from 'v2w-stream'
const r = geoRules('estuary', {settlement: .93})
const tile = geography('estuary', 8131, -1, 0, r)
console.log(tile.fingerprint, tile.lots, tile.biomes)
console.log(network('estuary', 8131, r).edges)
console.log(watershed('estuary', 8131, r).areas)
```

Use 'snowmelt' for a wild catchment. Positive X points east, positive Z south. Translate a tile by its signed indices times 220 metres in X and Z. Pass true in the sixth parameter for a visual proxy. Only near positions are solid. Liquid contains clipped water triangles with no motion role. Fingerprints cover local positions and do not authenticate assets. Pin the tarball and complete project separately. The 22 × 22 surface grid retains boundary samples at both resolutions. Survey fill and catchment areas cover the requested local window. The river profile is an analytic design. Erosion and ecology are approximations.

## Historical identity

0.8.1 trims high crowns on transfer mesas to keep the exit clear. For the original near mesh use generateTile(theme, seed, x, z, rules, '0.8.0'). The far proxy is unchanged. The workshop preserves this distinction when reopening saved projects.

Use the package version with the recipe, theme, uint32 seed and validated rules when identifying geometry. The four-argument API still accepts signed tile indices. Existing 0.7 clients should keep their pinned generator for older replays. Matching the v2w-stream/1 protocol alone does not identify package bytes.

```js
import {generateTile, parameters, controls, limits, themes} from 'v2w-stream'
const rules = parameters(themes[2], {shafts: 0.8, forest: 0.3})
const cell = generateTile(themes[2], 16838, 0, 0, rules)
console.log(controls(themes[2]), limits, cell.layout)
```

Pass the same optional rules to generateOutlook, tideway (open skies) or karstHeights (Subterra). limits gives the minimum, maximum and default in that order. Subterra remaps the watershed before sampling strata. Primary ascent wells stay open. Trees root at actual triangle centroids on mild, moist slopes. Sky worlds cut secondary gullies through shelves. The archipelago adds settlement terraces on elevated islands and chooses bridge connections per shared edge. Changing road width preserves sockets. The consumer controls light, colour, atmosphere, water, camera speed and clearance radius. Use full near triangles for safety checks. Arbitrary edited worlds require their own flight qualification.

## Lower passages

For the archipelago and silk themes, sample `tideway(theme,seed).height(x,z)` in absolute metres at eight equal subdivisions of each cell. Emit the southwest to northeast diagonal (between grid offsets (0,1) and (1,0)). This bed belongs to the consumer. Both near and distant packets already include solid ribs, with the same geometry and a route hint in each throat. Use one bed for both collision and rendering.

Flow follows Z under the archipelago and X under silk. The transverse coordinate is `axis(lane,along)`. Arches sit below the normal flight paths, including a first arch at −550 m along lane zero. A second, winding set of trenches crosses the main cuts at seed-dependent intervals. The lower route does not change spawn, surface identities above the basin, or the karst recipe. Use the package version when caching cells.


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

The original RC.2 pairing used Jielliuq 0.6.0-rc.1 and Skimmer 0.14.0-rc.2. The original finite lab and hybrid-world v1 asset loaders remain separate.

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

## Integration

For a separate bridge variant import from `v2w-stream/flight` and use `crossingTile(theme, seed, x, z, far)` and
`crossingSpawn(theme, seed)` with snowmelt or estuary. Its recipe is
`v2w-crossing/1`. This adds an open-ended viaduct over the main river and
physical piers. Never substitute it for a saved geography project. Treat
`liquid` as visual only. The unsigned tile signature detects stale packets.
Authenticate the archive separately against a trusted release digest.
Static GLB imports have no generator authority or streaming entitlement.

## Tidal routes and motion feedback

Use `v2w-stream/tidal` for the recipe, launch point, scored gates and sampled deck translations. The three development archives have identical geometry sources. The study subpath arrived in dev.2. Flight records from dev.1 and dev.2 pair with Jielliuq 0.10.0-dev.1. New records from dev.3 pair with Jielliuq 0.10.0-dev.2. The latter corrects an intrinsic hinge traversal error. Keep the original SDK for historical engine replays. Only a host using `v2w-stream/study` supplies Three 0.187.0 and a compatible sphere sweep adapter. No inference or network service is required.

`studyTidalFlight(trace, ChunkedWorldAdapter, {revise:true})` rechecks a bounded recording. Call it in a worker outside the simulation loop. Keep the original seed and offer the returned revision as a separate route. A no-contact result applies only to the tested chords and time interval. Unknown space, missed shield contacts and incomplete evidence do not authorize changes. Check that the recording is complete before offering an alternate route. Test the policy again on the new geometry. Different contacts can change the following trajectory.
