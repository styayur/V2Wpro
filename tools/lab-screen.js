// Seed screening for the Morphogenesis Lab.
//
//   node tools/lab-screen.js --seeds 10 [--from 1000] [--stride 7919]
//        [--theme silk-expanse] [--method grammar] [--measure] [--out file.json]
//        [--archive file.json]
//
// Generator validation, geometry validation and world statistics are always
// recorded. --measure additionally exports each world and runs the geometry
// qualification, which is the slow part. --archive writes the quality-diversity
// archive over the same sweep.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DescriptorArchive } from "../lab/core/archive.js";
import { describeSkeleton, describeWorld } from "../lab/core/descriptors.js";
import { screenWorld } from "../lab/core/screen.js";
import { exportLabPackage } from "../lab/export/package.js";
import { measureLabPackage } from "../lab/export/measure.js";
import { generateWorld } from "../lab/worlds/index.js";

function parse(argv) {
  const options = { seeds: 10, from: 1000, stride: 7919, theme: "silk-expanse", method: "grammar", measure: false, out: null, work: null, archive: null };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag === "--seeds") { options.seeds = Number(value); i++; }
    else if (flag === "--from") { options.from = Number(value); i++; }
    else if (flag === "--stride") { options.stride = Number(value); i++; }
    else if (flag === "--theme") { options.theme = value; i++; }
    else if (flag === "--method") { options.method = value; i++; }
    else if (flag === "--out") { options.out = value; i++; }
    else if (flag === "--work") { options.work = value; i++; }
    else if (flag === "--archive") { options.archive = value; i++; }
    else if (flag === "--measure") options.measure = true;
    else throw Error("Unknown option " + flag);
  }
  return options;
}

const round = (value, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits;

async function main() {
  const options = parse(process.argv.slice(2));
  const seeds = Array.from({ length: options.seeds }, (_, i) => options.from + i * options.stride);
  const work = options.work ?? path.join(process.env.TEMP ?? ".", "morphogenesis-lab-screen");
  if (options.measure) await mkdir(work, { recursive: true });
  const rows = [], seen = new Map(), archive = new DescriptorArchive();
  for (const seed of seeds) {
    const started = Date.now();
    const world = generateWorld(seed, { method: options.method, theme: options.theme });
    const descriptor = describeWorld(world, describeSkeleton(world.skeleton));
    const screening = screenWorld(world, { descriptor, seen });
    const row = {
      seed,
      generatorOk: screening.generatorOk,
      violations: screening.violations,
      duplicateOf: screening.duplicateOf,
      reasons: screening.reasons,
      passes: screening.passes,
      descriptor,
      world: {
        solids: world.solids.length,
        routes: world.routes.length,
        anchors: world.anchors.length,
        buildings: world.buildings.length,
        landmarks: world.landmarks.length,
        ...world.stats,
      },
      measured: null,
      buildMs: Date.now() - started,
    };
    if (options.measure) {
      const directory = path.join(work, `${options.theme}-${seed}`);
      await rm(directory, { recursive: true, force: true });
      const exported = await exportLabPackage(world, directory);
      const measured = await measureLabPackage(directory);
      row.measured = {
        ok: measured.ok,
        problems: measured.problems,
        warnings: measured.warnings.length,
        hostProblems: exported.hostProblems,
        spawnClearanceM: round(measured.spawnClearanceM),
        minClearanceM: round(Math.min(...measured.routes.map((r) => r.minimumClearanceM))),
        maxSupportErrorM: round(Math.max(...measured.routes.map((r) => r.maxSupportErrorM)), 6),
        routeLengthM: round(measured.routes.reduce((sum, r) => sum + r.lengthM, 0), 1),
      };
      await rm(directory, { recursive: true, force: true });
    }
    if (screening.unique && screening.generatorOk) {
      archive.add({ seed, method: options.method, theme: options.theme, descriptor, measured: row.measured });
    }
    rows.push(row);
    const d = row.descriptor;
    console.log(
      String(seed).padStart(8), row.generatorOk ? "ok " : "BAD",
      "E" + String(d.edges).padStart(2), "N" + String(d.nodes).padStart(2),
      "cyc" + String(d.cycles).padStart(2),
      "runs" + String(d.runs?.count ?? 0).padStart(3),
      "len" + String(Math.round(d.totalLengthM)).padStart(5),
      "tris" + String(row.world.triangles).padStart(6),
      row.duplicateOf !== null ? "dup-of-" + row.duplicateOf : "",
      row.reasons.length ? "screen:" + row.reasons.join(",") : "",
      row.measured ? (row.measured.ok ? "measured-ok" : "measured-FAIL") : "",
    );
  }
  const valid = rows.filter((row) => row.generatorOk);
  const mean = (pick) => valid.length ? round(valid.reduce((sum, row) => sum + pick(row), 0) / valid.length) : 0;
  const summary = {
    seeds: rows.length,
    generatorValid: valid.length,
    duplicates: rows.filter((row) => row.duplicateOf !== null).length,
    measured: rows.filter((row) => row.measured).length,
    measuredOk: rows.filter((row) => row.measured?.ok).length,
    passedScreening: rows.filter((row) => row.passes).length,
    archiveCells: archive.coverage.filled,
    archiveCoverage: round(archive.coverage.fraction, 4),
    meanEdges: mean((row) => row.descriptor.edges),
    meanCycles: mean((row) => row.descriptor.cycles),
    meanRuns: mean((row) => row.descriptor.runs?.count ?? 0),
    meanLengthM: mean((row) => row.descriptor.totalLengthM),
    meanTriangles: mean((row) => row.world.triangles),
  };
  const record = { tool: "tools/lab-screen.js", method: options.method, theme: options.theme, seeds, summary, rows };
  if (options.out) {
    await mkdir(path.dirname(path.resolve(options.out)), { recursive: true });
    await writeFile(options.out, JSON.stringify(record, null, 2) + "\n");
    console.log("wrote", options.out);
  }
  if (options.archive) {
    await mkdir(path.dirname(path.resolve(options.archive)), { recursive: true });
    await writeFile(options.archive, JSON.stringify(archive.toJSON(), null, 2) + "\n");
    console.log("wrote", options.archive, JSON.stringify(archive.coverage));
  }
  console.log(JSON.stringify(summary));
}

await main();
