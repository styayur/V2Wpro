# Morphogenesis downstream measurements

The [Jielliuq candidate](https://github.com/styayur/Jielliuq/pull/12)
ran in the [isolated Skimmer checkout](https://github.com/styayur/Skimmer-Scraper/pull/140).
Use Node 24.24.0 and npm 11.21.3. Start with the host and archive hashes
in [stable.json](../stable.json). Run npm ci in both projects. Keep the
existing RC.6 default and install both trial pins via the host postinstall.
The trial verifier loads RC.7 for both rendering and collision.

Generate ORIGINAL in the 0104f7c9 host following the
[RC.2 procedure](https://github.com/styayur/Jielliuq/tree/1e3549a5504cc2230a7f9448127dcd2d309833ed/acceptance/morphogenesis-rc2).
Use the original Jielliuq acceptance/confluence/issue96.glb for MESH.
From the producer checkout run these commands with absolute paths.

    node tools/check-morphogenesis.js HOST NEW_JSON ORIGINAL
    node tools/profile-morphogenesis.js HOST MESH NEW_PROFILE_JSON

The original matrix checks both archive identities and runs 870 flights.
The wrapper changes only package identity and resolution, then compares
each entire output row to the independently pinned RC run. Archive
final-probes.json.gz contains all sampled paths. Its decompressed digest
is in summary.json. All 870 rows matched. This covers the three tile themes.

Each profile contains twenty 399-tick S-curve trials including real host
shield resolution, independent swept bounds and five cruise headings. The
browser uses an atan2 heading of −π on the original GLB. The old frozen
solver test separately retains +π. At the original heading the cruise
trial glides at 89, loses support at 239, enters recovery at 249 and is
free at 250. Release at boundary 276 is idempotent. Seven additional
flights were still supported at release. All seven initiated detach.
The two profile runs match on all trajectory hashes. No panel claim
extends to arbitrary approaches or physical input.

The three seeds 16838, 80190 and 507816 each load two rings, revisit at
large coordinates and return home. Per theme there are 1,188 motion
samples, 1,188 separate nearest queries and nine asynchronous prime calls.
Time units are microseconds. Planning steps include the entire motion step
when the next plan deadline changes. The separate nearest query uses 18 m.
The categories overlap and cannot be added. Heap is the Vitest worker
heap, geometry is host-estimated CPU bytes. For the nine streaming samples,
P95 and P99 are both the maximum. The profiles ran alongside browser tests.
They describe load and variability only. Jielliuq's original paired test
remains the release performance gate.

## Release archive

The original candidate records above keep their original hashes. For the
0.6.0 documentation repack use the [release pins](../release.json).

    node tools/check-morphogenesis.js HOST NEW_JSON ORIGINAL --release

This mode checks the identical tracked host tree before accepting a new
squash commit ID. Both modes enforce the frozen probe and harness hashes,
both archive pins and all 870 complete records. The host ships its isolated
0.7.0-rc.7 stream archive. The separate 0.8.0 producer retains its own
release, rules and content identity. The seam test exercises that current
producer and does not grant it the older archive's motion qualification.
