# Semantic Fusion · Alpha.2 candidate history

Work began on codex/semantic-fusion from PR #27 cf41741, separate from main 508e92e. Stable and preview app SHA-256 prefixes 18727a8b and c374cecd checked over HTTPS. No deployment. Skimmer #142 draft d570d29 differs from installed 4eb9822 by acceptance files only.

- Alpha.1 node --test passed 143/143. Replayed both 12-input comparisons on Node 24.24.0 using FFmpeg 2024-11-28. evidence/fusion/alpha1.json is against 45e08d7, 091.json against 508e92e (corrected the harness's constant baseline label). compare.json retains the measured cuts and counterfactual. rigid.json covers the released 0.7.0 bounded SDK only.
- Reproduced 14 → 1 before compilation. photograph bypasses observe/addImage. The plan was to route by measured support, preserve unknowns and test contradictions before measuring edits and gameplay. Flight and endurance tests used elapsed time.
- The baseline used cf41741, FFmpeg and `tools/semantic-benchmark.js` against a separate 0.9.0 checkout. Local trial outputs were kept apart from accepted evidence.

## First integration

Image mask routing, text binding, bounded relations and lifted decks, worker invalidation, replay transactions and two examples implemented. Baseline real contact 10003 m, diagonal 10110 m, lateral 2204 m and shaft return to 120 m. Wrong turn theme silk selected legacy and failed the engine assertion. Corrected silk-expanse achieved 1101 m. Basin lab build reached 1250 m in actual game. Preserve original host pin. Tests caught out-of-date experimental producer and an editor cancellation race. Fixed by refreshing producer data and separating Cancel. First software run chose D3D11, repeated with explicit SwiftShader. Benchmark split frozen before assessment. Browser comparisons, CI, offline tests and the endurance run were still pending at this stage.

## Alpha.2 candidate review · 2026-12-21 UTC

PR #28 built on cf41741 with previous head 429c0c8. The original Stable entry remains 508e92e. Workflow PR #29 merged as dbdc9dcf7472439e91dd62cd98ce1778e9598386 using the required squash strategy on main. No Alpha product files in that PR. Publication was restricted to the integration branch.

The first Guntersville result followed shadows. Added a thin-core trace and verified eight manually read water positions. Replayed 149 local tests with FFmpeg. See [the Fusion study](docs/fusion.md) for actual measurements, 34-case baseline, rejected proposals, the 10 km flight, feedback, downstream versions and limitations. Candidate app 82844f77c9bb2cb7bf61d115c2237b5eadda68cde87a3549ea78cb8c6d3f113d and worker 260b01136c01163272db4742135a7ee476355bae98374ec9c6911f8100de013a. Superseded continuous runs of 720 and 945 seconds kept separate. Replacement wall-clock run started 04:24:39 UTC and was measured by its own `verifiedSeconds`. Partial runs cannot be added together.

The Alpha.2 review plan required CI and SARIF review, a clean rebuild with `core.autocrlf=false`, a pinned dispatch with both commit pins, `preview_run`, `preview_digest` and version, and verification of each live root at its own revision. It also required seven assets, a draft download and an anonymous retest after prerelease publication. These were acceptance criteria for that candidate. See the [current deployment procedure](docs/deployment.md) for new builds.

## Final orthophoto route

The reviewed 3c1cfe50b55a30fdd58d7a4e1355a560c3902517 passed CI, CodeQL, re-extraction, offline browser checks and byte-for-byte rebuilding of 134 files. A supplementary USGS reach missed dark water. The updated route is documented with two licensed source images in examples/fusion. Repeated the 34-case suite without changing the split, 150/150 local tests passed. The prior soak stopped at 1200 seconds and is retained separately. The final run on app a02326b9df0ecdb1451baa4c3f4b0a6ab016729c8183b33f2aacf38cf56f705a with the same worker began at 04:43:18 UTC with a separate log. The start time alone does not establish a completed hour. The recorded command for a fresh run was `node tools/soak.js dist continuous 3600 NEW_OUTPUT` with `D3D=1` and `GEOGRAPHY=1`.
