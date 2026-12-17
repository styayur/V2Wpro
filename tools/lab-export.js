import { generateWorld } from "../lab/worlds/index.js";
import { inspectWorld, writeJSON } from "../lab/experiment.js";
import { lstat } from "node:fs/promises";

const [theme,method,seed,out,edges]=process.argv.slice(2);
if (!out) throw Error("Usage: node tools/lab-export.js THEME METHOD SEED NEW_DIR [TARGET_EDGES]");
for (const file of [out,out+".recipe.json",out+".inspection.json"])
  if (await lstat(file).catch(e=>{if(e.code!=="ENOENT") throw e;})) throw Error("Destination exists");
const w=generateWorld(Number(seed),{theme,method,params:edges?{targetEdges:Number(edges)}:{}});
const report=await inspectWorld(w,out);
await writeJSON(out+".inspection.json",report);
console.log(JSON.stringify({seed:w.seed,geometry:report.measured.ok,experimental:true,screening:report.reasons,
  host:report.hostProblems,problems:report.measured.problems,hash:report.measured.manifestSha256}));
if (!report.generatorOk || !report.measured.ok || report.hostProblems.length) process.exitCode=1;
