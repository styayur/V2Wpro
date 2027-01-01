# Historical checkpoints

For the current source see the [README](README.md). Check the [live manifest](https://styayur.github.io/V2Wpro/build-manifest.json) and [release tags](https://github.com/styayur/V2Wpro/releases) separately. Each test count, version and platform limitation below belongs to its own checkpoint.

## Convergence 0.10.0

[0.10.0 archive](https://styayur.github.io/V2Wpro/preview/convergence-stable/) · [Release scope](docs/release-0.10.0.md) · [SDK and migration](docs/sdk.md) · [Deployment and rollback](docs/deployment.md)

Physical mobile devices remain NOT_VERIFIED. The eight-hour data belongs to Beta.1. Release-specific evidence accompanies each GitHub Release.

## Convergence 0.10.0-rc.1 archive

[Release scope](docs/release-0.10.0-rc.1.md) · [SDK and migration](docs/sdk.md) · [Preview](https://styayur.github.io/V2Wpro/preview/convergence-rc/)

## Convergence 0.10.0-beta.1 archive

[Convergence](https://styayur.github.io/V2Wpro/preview/convergence/) is the archived Beta. [0.9.1](https://github.com/styayur/V2Wpro/releases/tag/v0.9.1) and both historical Alpha previews stay available. See the [field manual](docs/manual.md), [release notes](docs/release-0.10.0-beta.1.md) and [integration limits](docs/convergence.md).

[Skimmer-Scraper 0.18.0](https://github.com/styayur/Skimmer-Scraper/releases/tag/v0.18.0) uses the 0.9.1 terrain provider and Jielliuq 0.7.0 on designated links. The 0.10.0-beta.1 stream package remains a separate research and authoring release.

## Spatial Cognition Alpha.3 history

See [the study](docs/spatial.md) and [release scope](docs/release-0.10.0-alpha.3.md). Production flight admission and Beta qualification remain separate.

## Toposemantics Alpha history

The original workshop, CLI and stream package targeted 0.10.0-alpha.1. See the [acceptance record](docs/toposemantics.md), [user manual](docs/manual.md) and [published versions](https://github.com/styayur/V2Wpro/releases). The downstream host remains responsible for motion validation. A generator version, seed, rules and camera region identify the static export.

## Colorful Worlds Alpha history

The [canyon package](examples/verdant-abyss/manifest.json) adds two static flight lines alongside the unchanged seed 11 district. [Production and validation](docs/verdant-abyss.md) describes the v0.7.0-alpha.1 candidate and remaining limits.

## Urbanogenesis Phase 1 history

The architecture branch reconciles the coordinates, availability, bindings and host lifetime contract across the three repositories. The implementation branch builds a single finite district and a reproducible hybrid manifest. Development uses stable v0.6.0 as the compatibility baseline. [Architecture review](https://github.com/styayur/V2Wpro/pull/12)

| Producer check | Result |
| --- | --- |
| Seed 11 package | SHA-256 of manifest.json is `5358638989276ef3665b444c9abd0c48c44d645fd4a09769e9c81365056c28ae` |
| Offline verification | Exact sizes, hashes, GLB roles, 72 unique surfaces, typed references and recipe provenance |
| Seeds 0, 11 and 4294967295 | All five authored routes clear a 3.2 m radius hull along their chords |
| Seed 11 clearance | 10 m at spawn, at least 5.827 m of geometric clearance along the five routes |
| Mesh-only | Verified the physical binding remains identical after removing the optional splat file |
| Legacy | Existing Continuum, Lattice and contact fixtures reproduce exactly |
| Automated tests | 53 passed on Windows with Node 26.14.0 and FFmpeg |
| Build and audit | Static site build, dependency notices, contract fingerprint check and npm audit passed |

A wide-angle in-game review identified plain tower feet and dark uninterrupted facade bands. The second appearance pass bakes four original patterned finishes and redraws the distant skyline. Both appearances share identical collision, spawn, transform, motion, semantic and structure bindings. The initial package is available at commit `63e34c3d1039ab26febbaf0c15329df5a319f2db`.

The first local regression run found a misplaced legacy triangle counter and a missing FFmpeg path. Both causes and their retest are recorded in the [producer measurements](acceptance/urbanogenesis/vertical-core.json). The [compiler commands](docs/urbanogenesis.md) reproduce the package and geometric report. The host owns the epoch, final collision decision and trusted replay record. Downstream flight, rendering, Windows, Radeon 780M and subjective flight evidence are tracked by the joint effort. This checkpoint leaves the formal version at v0.6.0.
