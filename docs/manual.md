# Convergence · 0.10.0 · Field manual

Check the [site version](https://styayur.github.io/V2Wpro/build-manifest.json) or offline release tag. Export a JSON backup before switching versions.

For 0.15 choose **B → Shipwright Bay → E → Genesis**. Paint a region, remember a cell, plan a crossing or try three scripted pilots. Save the project before leaving. Open **E → Tidal replay** to study complete historical flights. [Step-by-step controls](memory.md) · [Tidal study](tidal-repair.md).

For 0.14, open B → Shipwright Bay or use From references → Infer coast rules. [Flight controls, local editing and recovery](sea-lanes.md).

This manual preserves the 0.10.0 controls and preview links. For 0.13.0, start with the [Autogenesis guide](autogenesis.md) and back up your project JSON before editing.

## Convergence controls

Layers opens the library, sliders opens tools and i opens language and help. The viewport follows browser resizing. Request native fullscreen explicitly in tools and exit there or using browser controls. Use the [SDK and migration guide](sdk.md) for storage recovery and the edit, export, fly and revise workflow.

[Try Convergence 0.10.0](https://styayur.github.io/V2Wpro/preview/convergence-stable/) · [Offline build](https://github.com/styayur/V2Wpro/releases/tag/v0.10.0) · [Release notes](release-0.10.0.md) · [Contracts and limits](convergence.md)

Export your original JSON before editing. Import files from the [RC preview](https://styayur.github.io/V2Wpro/preview/convergence-rc/) through the library.

Import Confluence Basin. Press E, choose Genesis and check gallery clearance. Select the upper gallery and hold W until contact. Release W, reopen the check and compare the extensions. Export the review or apply the proposal. Fly west again for 50 m and release W. Reopen the check to see the result. Look back toward the entrance or undo the edit in Genesis.

Import examples/spatial/quays/project.json in the library. Press E, open Genesis and choose Spatial relationships. Select a bend, edit its width and check the generated result. Undo and redo are in Genesis. For a layout comparison, import examples/district.glb as a reference and choose Preview optimization. The cost includes unresolved observations. Undo optimization restores the prior layout. Generate and save a copy to keep an edit. Stereo analysis requires a separate experimental installation.

## From an aerial to a flight

1. Open [the preview](https://styayur.github.io/V2Wpro/preview/spatial-cognition/) or extract the entire offline ZIP and open Open.html. Use **B → From references**. Select examples/meanders.jpg and examples/fusion/basin.txt together. Choose Spatial relationships · Alpha. A typed brief also counts toward the six inputs. Each file can occupy up to 64 MB, the whole batch up to 96 MB. Cancel during analysis if needed.
2. Pick an anchor on the north-up plan. Review source names, observations and confidence. Positions use design metres. Flow direction and tree placement need review. Revise size, position or locks. Change the predicate, gap and strength on a relation. Expand JSON to inspect support or set maxGap. Check the implicated edges if constraints conflict. Hard constraints stay in force until you edit them.
3. A first design can intersect a road. For the corrected versions, use **B → Import** with examples/fusion/basin/project.json or examples/fusion/citadel/project.json. Toggle semantic guides in **E → Inspector**. Select an anchor in the world. Return via **E → Genesis → Spatial relationships**.
4. In Citadel set n7 height from 52 to 65 and choose Check and generate. Wait for terrain to settle. Compare, undo or redo. Check clearance before flying. Save and export through Exchange. Reopen through the library. Export before moving an offline folder. Inspect thumbnails and filenames before sharing. Keep a backup of imported Alpha.1 files.

[Protocol, reproducible runs and limits](fusion.md)

## Spatial relationships · 0.10.0-alpha.1

Extract the entire offline ZIP and open Open.html, or use the separate preview. Press B and choose From references. Pick one local file or enter a brief. Choose Spatial relationships · Alpha. Inspect the source, preview, unknowns and confidence. North is up. Orange marks selection and dashed lines mark soft relations. Edit positions, width, height and locks. Select an edge to edit its predicate or expand the JSON editor and read back a validated revision.

Try “river, dense forest on the west bank, steep cliffs, two-level branch caves”. Look below the surface or use a section. For an artificial layout try “river, 3 towers on the east bank within a district, connect by footpath”. The middle tower starts on an arterial. Change the south coordinate of n5 to 82 m before generation. Reopen with E and Genesis. Wait for terrain to finish before saving. Export through Exchange and import via B. Esc returns and i opens help. Check media rights before sharing a project containing a thumbnail.

Convergence 0.10.0 reads the 0.9.1 library on first use. Subsequent saves go to a separate library. Export a backup before switching versions. Old projects and scene graphs are readable. Version 0.9.1 cannot read the newer relationship projects. Single views lack reliable scale and depth. Cuts may cross unrelated spaces. Only specified meshes and probes are tested. Motion attributes are descriptive. Video support depends on local codecs. See [protocol and limits](toposemantics.md).

## Follow a watershed

B → Snowmelt Reach opens seed 66107. E → View offers Lake, Confluence, Skylight and Lower stream. Switch to Section and move the cut to see the two stacked galleries. At Copper Quays, seed 8131, follow the bridge through the market to the tunnel. The three historical worlds have upstream and downstream observation stops. A view switch places the camera directly. Use the movement controls for continuous travel.

Click the terrain and open Inspector. Height, estimated humidity and heat use the surface sample at the selected XZ or at the view target. The D8 figure estimates how much of a 580 m square drains into a channel before reaching its perimeter. Water has a visual surface only. The ground, roads, plants, tunnel lining and riverbed are solid in the nine near tiles. The survey does not predict floods.

## Create from a spatial plan

In B → From references, choose one image (JPEG, PNG or WebP), video, text, static GLB or scene JSON and optionally add a short brief. Select Extract spatial plan. Use the plan or the accessible list to select a feature and adjust east, south and size. Review unknowns and confidence. Export the graph to retain edits. Generate, then use E → Genesis → Scene graph to adjust it again. Changing a position against an ordered edge produces an error. Inspect relations under JSON, or use a different interpretation. Undo and compare before saving. Keep scene and project JSON files separate.

The local video sampler reads up to nine seconds at four samples per second. Motion proposals use coloured contours and relative expansion. River order and distances inferred from a single photo are design assumptions. The GLB path reads static triangle positions and node matrices. Unsupported codecs, sparse, skinned and externally referenced geometry need conversion. No upload or account is needed.

Try importing the project.json files under examples/cases/meanders, district and reference. The corresponding scene.json opens in the spatial plan editor. For a reproducible run, use Node 24 and FFmpeg. Run `npm ci` in the source checkout, then `node tools/geogenesis.js examples/meanders.jpg playtest/river 4`. The output directory must have unused filenames. Existing work is preserved. A failed run writes failure.json. Only an accepted iteration produces project.json.

Projects created in 0.8.0 and 0.8.1 retain the original stream generator identity. To match a diagnostic, use the same version, seed, settings and camera tile. The GLB contains physical triangles only. Use Fly to return to the original entry before checking a flight from that location.

Open [the workshop](https://styayur.github.io/V2Wpro/) or extract the full offline ZIP and open **Open.html**. Use a current WebGL2 browser. The local edition needs no account, network or package install. If your browser restricts file access, run `python -m http.server 8080 --bind 127.0.0.1` in the extracted folder and visit http://127.0.0.1:8080/.

## Your first world

Drag to orbit Celestial Isles. Scroll or pinch to approach the trees on a mesa. Click the ground, right-click or long press for actions. Choose **Focus here** for a close view. **I** opens the manual with the last picked triangle and its procedural origin. Esc goes up a level or resets the view. The upper-right B, E and i buttons work with touch or a keyboard.

**B** opens the world library. Choose New, a theme, a 32-bit unsigned seed and a name. Built-in worlds are starting points. Save a copy before trying another world. Saved → Manage lets you rename, duplicate, favorite, export or move to Trash. To recover a deleted world, select its name in Trash and restore it. To free a library slot, export the world if needed, then select Delete permanently and confirm. A damaged library falls back to the previous valid snapshot when available. The browser may evict storage or refuse writes. Keep exported JSON files outside the browser, especially when changing the website address or moving the offline folder.

**E → Genesis** edits the current stream. Move a slider and release it. Lighting, material warmth, water and motion settings reuse the mesh. Geometry changes regenerate a bounded working set in two workers. Wait for the progress readout to disappear. Compare with the initially loaded version using Before and After. Undo and Redo cover 40 changes per session. Defaults resets the rule set. Set the seed separately and choose Regenerate. Advanced rules accept a JSON object. Unsupported fields and out-of-range values are rejected.

* In the sky worlds, scale, relief and valley width control the tidal bed far below the road. Use See valley to inspect it. Water is a visual layer. Collision comes from the solid bed.
* In the isles, vegetation follows the growing region. Settlement adds lookout terraces on high satellite islands. Crossings controls lateral connections outside launch basins. Some exits are jumps.
* In Subterra, follow the blue ledge through the cavern. The main opening stays open even with secondary shafts set to zero. Explore Surface, Underpass and Section from View.
* Silk has two interwoven routes with banks and rolls. Road width changes the main ribbon. Each theme exposes the controls it supports.

## Movement and evidence

WASD moves along the view and sideways. Drag in flight to steer. Use ↑ and ↓ for altitude, ← and → for yaw, R and F for pitch, Space for boost. Hold the touch arrows for movement. **View → Fly** returns to the generator entry. Flight waits when physical coverage is missing. If trapped by edited geometry, reset the view. Overview frames a region. The plane in Section cuts rendering only.

**Inspector** shows the loaded render and physical meshes, main paths, lower hints, cell bounds and body-radius samples. The near ring uses the same positions for contact and display. The far ring is visual only. Camera margin measures nearby triangles up to 100 m. Routes and spheres are hints. A recorded Skimmer flight is a separate observation. Statistics count the vertex arrays and renderer objects, not total driver memory.

**Save & export** writes a project, frame or the nine physical tiles as a static GLB. Keep the exact project, pose and tile set for report readback. The host may pick its own spawn. Use the intended entry and check its coordinate transform in Skimmer. Load the downloaded diagnostic against the matching GLB. Byte or layout mismatches are rejected. An edited world has no automatic flight qualification.

### Long flights and recovery

Celestial Isles and Silk Expanse also offer **Valley GLB**. This exports a fixed line of 49 full tiles from the origin, independent of your camera. Fly toward negative Z in the isles or negative X in the expanse. The horizontal entry is tested over 60 m against the mesh. Steering is still needed. Choose **Read a valley flight report** before selecting that diagnostic. Standard Skimmer may select legacy motion for an unfamiliar GLB. The trial reports apply only to the named files and build.

For Relay District choose **Save GLB** to start at the crest above the facade. Use **Archive GLB** only for replaying old records. The old course can hit the facade.

Under **E → View**, Auto starts at 65% per axis when a software renderer is identified. Full keeps the original resolution cap. Economy uses 65%. A still view stops drawing. For a missing tile try **E → Inspector → Retry terrain**. After browser storage errors, export to a file before switching worlds or reloading. Restoring a backup may omit preview images. Reopening a project retains the producer version.

## Local references and studies

B → From references → Colour study accepts up to six files, each up to 64 MB, plus a brief. The local sampler selects three video frames from five times. Pixels guide warmth, light and relief. Keywords such as forest, valley, cave and silk select design rules. GLB mesh counts guide settlement. Review the measurements, generate and adjust the result. The reference log stores filenames, hashes and the entered brief. Review these before sharing. The generated geography is approximate.

B → Studies keeps the original WorldIR interpreters. E → Research opens seed controls, the Motion Inspector where supported, sources, prototype or recipe editing, exports and report readback. Tap I for help or hold I/K to pitch in spatial studies. Import a bundled-asset WorldIR through B. Use `node cli.js preview path/to/world.json` for a custom GLB project. See the [flight study tutorial](../web/guide.html#en) and [rule compiler](compiler.md).

## Integration 0.9.1

Open 0.9.0 projects directly. Export before changing device. Neutral departure margins at 0.55 s and 1 s screen the tangent for possible impact. Crossing tiles require a host using the separate flight entry point. For offline use extract the entire archive and open Open.html.
