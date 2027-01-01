# Stream and motion acceptance on Skimmer 0.17.0

The host was Skimmer-Scraper aa28e2416977a3fb14a2fd2dd8bca8281d534061. Only the candidate packages and test harness were overlaid in an isolated checkout. No client release or change to the shipped motion selection is implied.

On stream RC.6 the original course matrix produced ten impacts in the ten lateral departures in Luminous Subterra. The first left departure on seed 16838 reached the adjacent rim at tick 411 after returning to free flight on tick 228. The same matrix on RC.7 completed all 150 routes without a blocked step or missed assertion. The mesh identity, seam, large-coordinate revisit and disposal checks also passed. These are fixed-step tests without physical controller or frame-rate measurements.

To repeat, install the host lock with npm ci, build and pack Jielliuq bd5e2acd and use the archived 0.7.0-rc.7 stream package. Packing the current stream directory will produce a different version. Before extracting, compare both archives with the SHA-256 values in [the original test](rc-joint.test.ts.txt) for `jielliuq-0.6.0-rc.1.tgz` and `v2w-stream-0.7.0-rc.7.tgz`. Stop on any mismatch. Place both archives under the host vendor directory and extract them with the package prefix stripped into node_modules/jielliuq-morph and node_modules/v2w-stream respectively. Copy rc-joint.test.ts.txt to tests/unit/rc-joint.test.ts and run npx vitest run tests/unit/rc-joint.test.ts. The test checks the two SHA-256 values and motion source identity before the course assertions.


See the [separate candidate matrix and raw profiles](stable-matrix/README.md) for the newer host.
