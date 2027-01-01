# V2Wpro · Mnemosyne · 0.15.0

[Open the world editor](https://styayur.github.io/V2Wpro/) · [Download an offline build](https://github.com/styayur/V2Wpro/releases/latest) · [Field manual](docs/manual.md) · [简体中文](README.zh-CN.md)

This checkout targets **0.15.0**. Check the tag on the download page and the version in the [live build manifest](https://styayur.github.io/V2Wpro/build-manifest.json) before choosing a guide. The offline and hosted editions can differ. Export your original project JSON before editing. To try World memory on an older installation, build this checkout using [Quick start](#quick-start).

In **0.15**, open **B → Shipwright Bay**. Choose **E → Genesis → World memory & style**. Change tower height and local rooflines, apply the brush, then save. Under **Flight studies** try a moving crossing or three scripted pilots. Open **E → Tidal replay** with the [original snowmelt flight](examples/tidal/snowmelt-original-flight.json) to compare the responsible rib and export a revision. [Memory guide](docs/memory.md) · [0.15 release scope](docs/release-0.15.0.md)

For the 0.14 coast workflow, open **B → Shipwright Bay**, Glass Strait or Amber Heights. Choose **E → Genesis** to set aircraft limits, check a 2.64 km flight path or change one district. Try **B → From references → Infer coast rules** with “shipyard pitch 28”. [Coast controls, SDK and experiments](docs/sea-lanes.md) · [0.14 release scope](docs/release-0.14.0.md)

V2Wpro generates 3D worlds from editable rules. Start above a floating archipelago. Select a terrace, follow a winding route or cut through a cavern. Use **B** for the library, **E** for actions and **i** for the field manual. Change a rule in Genesis, compare the result and export a project or a static GLB of the nine physical tiles. The local reference tool suggests rules from sampled video, images, GLB metadata and a brief. Review every suggestion before treating it as a design decision.

On first use, 0.15.0 can read libraries from 0.14.0, 0.13.0, 0.10.0 or earlier. It saves projects in a separate library. Keep the original library and source files.

[Autogenesis guide](docs/autogenesis.md) covers local depth packets, incremental verification, bounded world edits and flight-based revisions. See the [release notes](docs/release-0.13.0.md) and [published builds](https://github.com/styayur/V2Wpro/releases).

On mobile the world fills the available viewport. Tap the layers icon for the library, sliders for tools and i for language and help. For Copper Quays or Snowmelt Reach use **Save & export → Skimmer GLB** to fly a static region in Skimmer 0.18.0.

## Try a route edit

Import Confluence Basin. Press E, choose Genesis and check gallery clearance. Select the upper gallery and hold W until contact. Release W, reopen the check and compare the extensions. Export the review or apply the proposal. Fly west again for 50 m and release W. Reopen the check to see the result. Look back toward the entrance or undo the edit in Genesis.

Import [Parallax Gorge](examples/spatial/falls/project.json) or [Twin Crossings](examples/spatial/quays/project.json) from the library. Choose **E → Genesis → Spatial relationships** to preview a layout before generating it. [Research and limits](docs/spatial.md)

Use **B → From references** to select [the aerial](examples/meanders.jpg) and [the basin brief](examples/fusion/basin.txt) together. Choose Spatial relationships. Inspect the linked observations and any conflicts. Import [Confluence Basin](examples/fusion/basin/project.json) or [Stratified Citadel](examples/fusion/citadel/project.json) directly from the library. Keep your originals. [Protocol and measurements](docs/fusion.md) · [Stable site](https://styayur.github.io/V2Wpro/)

![Twin Crossings](evidence/spatial/quays.jpg)

[Snowmelt Reach](https://styayur.github.io/V2Wpro/?world=snowmelt&seed=66107) and [Copper Quays](https://styayur.github.io/V2Wpro/?world=estuary&seed=8131) share a watershed, ecology and two connected underground galleries. Follow a valley into a market, across a bridge or down a shaft. Inspect an object with E. B → From references → Extract spatial plan makes an editable graph from a single input. The original colour study remains available.

![Copper Quays at the crossing](evidence/geogenesis/art/estuary-orbit.jpg)

Run `node tools/geogenesis.js examples/reference.mp4 playtest/arches 4` with FFmpeg installed. Import playtest/arches/project.json from B. The selected scene, measured scores, failures and source digests stay in the output directory. See [generation, experiments and limitations](docs/toposemantics.md) and the [agent workflow](skills/v2wpro/SKILL.md).

![Celestial Isles at seed 16838](evidence/cosmogenesis/desktop-en.jpg)

[Open the Motion Inspector](https://styayur.github.io/V2Wpro/?world=topogenesis) · [Flight study tutorial](https://styayur.github.io/V2Wpro/guide.html) · [Measured rule revisions](docs/topogenesis.md) · [简体中文](README.zh-CN.md)

Generate a floating archipelago, a woven surface field or a luminous cave network with the [stand-alone stream generator](stream/README.md). Run `npm pack ./stream` for the browser and Node package. See the [Lab study](lab/experiments/REPORT.zh-CN.md) for the original finite experiments and counterexamples.

## Quick start

Install Git and Node 24. To start from a new checkout, run the commands below. If you already have this revision, start with `npm ci` in its root.

```sh
git clone https://github.com/styayur/V2Wpro.git
cd V2Wpro
npm ci
node cli.js preview
```

Open the printed address. For the downloadable edition extract the entire archive, then open **Open.html** in a WebGL2 browser. Save exported JSON before clearing the browser's local data. The media CLI uses FFmpeg. Blender is optional. If local files are blocked, run `python -m http.server 8000 --bind 127.0.0.1` inside the extracted folder and open http://127.0.0.1:8000/.

Run `npm run build` and `npm test`. Install Chromium through Playwright to run `npm run test:sandbox` and the five-minute `npm run test:stream`. See [measurements and limitations](docs/consolidation.md).

For a longer flight choose **E → Save & export → Valley GLB** in Celestial Isles or Silk Expanse. Save the project and match the report to the same valley export. See the [test matrix](docs/consolidation.md) for differences between standard and experimental Skimmer imports.

## Historical studies

Choose **B → Studies**, then **E → Research** for the original WorldIR tools, including the Motion Inspector where supported.

| Study | What to look for |
|---|---|
| Canopy · Reading Rooms | The chair becomes a landmark. Shelving becomes repeated bays in branching galleries. Compare the room with the supplied footage and review. |
| Caldera · Split Ascent | Terrain prototypes at different heights organize a climb and return route. The input is an authored brief. |
| Lattice · Relay Exchange | Repeated portals and a timed dash on two routes that rejoin. The motion reference is an original authored animation. |
| Architectural Flight, Floating Archipelago, Motion Playground | The 1.0 documents still use their original interpreter and retain their v0.1.0 geometry fingerprints. |

## Rebuild from a review

```sh
node cli.js verify examples/reviews/canopy.json clip examples/canopy-source.mp4
node cli.js compile examples/reviews/canopy.json .v2w/reading-rooms.json
node cli.js generate .v2w/reading-rooms.json
node cli.js preview .v2w/reading-rooms.json
```

For a new video, ingest local files and run `node cli.js analyze` to produce a timestamped review task. A coding agent or human supplies the interpretation and rule design. The compiler validates evidence bindings, expansion bounds, collision clearance and route connectivity. Seeded variants and revisions can be replayed without another inference. No commercial API key is required.

[Compilation, revisions and migration](docs/compiler.md) · [WorldIR 2.0 and generation semantics](docs/morphogenesis.md) · [Coding-agent skill](skills/v2wpro/SKILL.md) · [Video case study](docs/case-study.md) · [Controlled comparison](docs/experiment.md) · [Asset workflow](docs/assets-v2.md) · [Downstream exchange](docs/downstream.md)

## Development

Run `npm test` with FFmpeg on PATH (or set FFMPEG to its executable), then `npx playwright install chromium`. `npm run evaluate` plays the legacy studies; `node tools/morph-evaluate.js` exercises the spatial worlds. The release contains screenshots, recordings, draw statistics, return-trip and memory observations. Install the agent workflow by copying skills/v2wpro into the target project's .agents/skills/ directory.

Three.js is the shipped renderer. Streamed views keep a moving window of nine physical tiles and 72 visual proxies. The WorldIR interpreters render finite scenes. The [application files](web/LICENSE) use AGPL-3.0-only. The SDK and standalone guide retain MIT. Check the [path rules and exclusions](LICENSING.md) for each asset. Preview and redistribution of third-party media follow the source-specific credits. [Credits](examples/CREDITS.md) · [MIT License](LICENSE) · [Historical WorldIR 1.0 specification](docs/worldir.md)

## Flight studies

[Vertical Core](docs/urbanogenesis.md) · [Continuum District](docs/continuum.md) · [Flight qualification](docs/contact-study.md) · [Verdant Abyss](docs/verdant-abyss.md)

## Earlier builds and previews

[0.10 offline build](https://github.com/styayur/V2Wpro/releases/tag/v0.10.0) · [0.10 notes](docs/release-0.10.0.md) · [Contracts and limits](docs/convergence.md) · [Migration and SDK](docs/sdk.md) · [Beta.1 archive](https://styayur.github.io/V2Wpro/preview/convergence/) · [Earlier Alpha.3 preview](https://styayur.github.io/V2Wpro/preview/spatial-cognition/) · [Alpha.3 notes](docs/release-0.10.0-alpha.3.md)

Export your original JSON before editing. Import files from the [RC preview](https://styayur.github.io/V2Wpro/preview/convergence-rc/) through the library.
