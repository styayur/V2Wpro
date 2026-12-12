# Urbanogenesis Phase 1

The architecture branch reconciles the coordinates, availability, bindings and host lifetime contract across the three repositories. The implementation branch builds a single finite district and a reproducible hybrid manifest. Development uses stable v0.6.0 as the compatibility baseline. [Architecture review](https://github.com/styayur/V2Wpro/pull/12)

| Producer check | Result |
| --- | --- |
| Seed 11 package | SHA-256 of manifest.json is `e461b282bcc1512f34135140ddf92998e271f20869c4252258c1dbbfb3ac17f9` |
| Offline verification | Exact sizes, hashes, GLB roles, 72 unique surfaces, typed references and recipe provenance |
| Seeds 0, 11 and 4294967295 | All five authored routes clear a 3.2 m radius hull along their chords |
| Seed 11 clearance | 10 m at spawn, at least 5.827 m of geometric clearance along the five routes |
| Mesh-only | Verified the physical binding remains identical after removing the optional splat file |
| Legacy | Existing Continuum, Lattice and contact fixtures reproduce exactly |
| Automated tests | 53 passed on Windows with Node 26.14.0 and FFmpeg |
| Build and audit | Static site build, dependency notices, contract fingerprint check and npm audit passed |

The first local regression run found a misplaced legacy triangle counter and a missing FFmpeg path. Both causes and their retest are recorded in the [producer measurements](acceptance/urbanogenesis/vertical-core.json). The [compiler commands](docs/urbanogenesis.md) reproduce the package and geometric report. The host owns the epoch, final collision decision and trusted replay record. Downstream flight, rendering, Windows, Radeon 780M and subjective flight evidence are tracked by the joint effort. This checkpoint leaves the formal version at v0.6.0.
