# Urbanogenesis development contract

The stable baseline is [Curvogenesis v0.6.0](https://github.com/styayur/V2Wpro/releases/tag/v0.6.0) at `ce1f2fb66a73367f4a3be08b85afe6636d1b72f2`. The main verification run [47260864845](https://github.com/styayur/V2Wpro/actions/runs/47260864845) passed. Its waiver applies only to Curvogenesis. Open issue [#8](https://github.com/styayur/V2Wpro/issues/8) requires paired predicted and downstream neutral departure clearance, including frozen full-relief seeds 79757 and 140053. No pull requests were open during the baseline audit. Three.js 0.187.0 and Ajv 8.20.0 retain their existing MIT notices. V2Wpro used MIT at that baseline. For later application code and third-party materials, check [the path-specific licensing notes](../LICENSING.md).

## Exchange

`v2w-hybrid-world` version 1 identifies a finite city by world ID, recipe version and uint32 seed. WorldIR 2.0 remains editable. All six representations share the same metre-based right-handed frame with Y up. A chunk references immutable resources by ID. Resources may be shared by several chunks. Bounds use world-space, closed min/max AABBs. Asset transforms use glTF column-major matrices. The schema specifies the supported version.

The generator plans district elevations, shared transfer sockets, street alignments and landmarks before expanding each block. Original architectural meshes provide both a terrain silhouette and explicit collision geometry. A companion reads declared locations and capabilities as typed data. Runtime observations and successful actions have their own evidence.

Phase 1 ships one finite Vertical Core district and one resident physics chunk. The hybrid package contains a visual GLB and an independent collision GLB. Only collider nodes in the collision GLB supply physics. Each collider has a unique persistent `extras.surfaceId` and a `skimmerRole` of `SURFACE` or `OBSTACLE`. All visual GLB meshes have the `DECORATION` role. The existing combined-GLB importer continues to serve legacy worlds. The skyline is a separate optional 32-byte-record Gaussian splat file.

The compiler owns content hashes, byte lengths, provenance, safe paths and bounded static-geometry validation. The motion engine owns the interpretation of surface capabilities. Downstream qualification records bind the geometry, solver build, route and seed. Architecture, implementation, game integration, qualification and release changes are reviewed separately. Qualification requires independent downstream replays, measured hardware performance and human observations before publication.

## Hybrid foundation v1

`coordinateFrame` is `{"units":"meters","up":"Y","handedness":"right"}`. Spawn holds `position` and `toward`, two distinct world points. Each immutable resource descriptor carries a logical `id`, a role, the local path `assets/<sha256>.<ext>`, lowercase hexadecimal SHA-256 over the exact file bytes, byte length, MIME type, source, license, world-space bounds, column-major transform, dependencies, LOD and geometric error. Phase 1 uses the identity transform and metre-space geometry. Regions own chunks. Chunks list their resources. Mesh, collision, motion, semantics and structure are required. Splats can be absent or disabled. Scene generation and save identity bind the world ID, world version and seed.

The host independently verifies bytes and checks the actual decoded geometry, placement, clock and body profile. The motion request is `{"profile":"stock","required":["static-surface"]}`. Its qualification binds worldId, worldVersion, seed, collisionSha256, motionSha256, transformSha256 and spawnSha256. The transform digest covers the 16 IEEE-754 binary64 little-endian matrix entries in glTF order. The spawn digest covers six binary64 little-endian entries, position then toward. Both normalize negative zero to positive zero and reject nonfinite inputs. Jielliuq checks host-trusted records binding that identity to the engine version, engine source, profile, supported capability and immutable replay. An imported manifest supplies design intent only.

Skimmer owns the clock, world epoch, surface generation, player input and final swept collision decision. A live surface is identified by physical package, chunk, persistent surface ID, epoch and generation. Resource leases pin a particular generation through each accepted query and trajectory. Retiring an epoch cancels outstanding work, releases accepted trajectories and prevents late loads from committing. A pending reader either acquires the current physics generation or fails closed. Visual acquisition and disposal operate independently. Unsupported or unqualified motion selects Legacy on verified collision. Missing core geometry prevents world activation. Mesh-only and hybrid modes share physics and layout identity.

## Compile and verify Vertical Core

Install the locked dependencies with `npm ci`. The sample under `examples/vertical-core` can be read directly offline. To rebuild in a fresh output directory, verify the bytes and independently measure the geometric clearance of each route, run the following commands.

```sh
node cli.js hybrid-export 11 playtest/vertical-core
node cli.js hybrid-verify playtest/vertical-core --reproduce
node cli.js hybrid-verify playtest/vertical-core --mesh-only --reproduce
node tools/qualify-vertical-core.js playtest/vertical-core
```

The limestone promenade enters a double-height arcade. A climbing copper ribbon turns back onto the elevated eastern gallery. To the west a jade helix wraps the tiered Aurora Spire. Five stepped garden houses establish the perimeter. Stone colonnades, brass mullions, warm window bays, roof gardens and water courts follow the existing geometry. Four original embedded PNG textures supply the finishes offline. Ten material batches carry the emitter's 31,316 visual triangles. The horizon contains 7,030 distant Gaussians. Seventy-two persistent collision nodes carry 9,772 triangles. Seed 11 starts at `[0,54,215]` facing negative Z with 10 m of solid clearance.

The skyline file describes an artistic horizon around the single resident district. Its centres begin roughly 610 m from the district origin. In the central flying area it uses the authored world frame. A host presenting the surrounding empty airspace can bound camera parallax in the exterior to keep the horizon distant. Such placement belongs to the visual adapter. The spawn, route, collision transforms and saved district stay in the authored frame.

The verifier checks every role against its MIME type and content path, rejects dangling or cyclic references, validates bounded GLBs through the existing importer and cross-checks route surface IDs. The `--reproduce` pass derives every descriptor and digest from the checked-out recipe, including its source and license. The geometry probe reopens the collision GLB and measures finite chord-to-triangle distance for every authored route. Flight qualification remains with Jielliuq and Skimmer. See the [three-seed measurements](../acceptance/urbanogenesis/vertical-core.json) and [implementation status](../STATUS.md).
