// Invoke the Jielliuq verifier in its own Node process so the MIT producer does
// not depend on the consumer package. Each trial gets an immutable package.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { mkdir,readFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { cases, writeJSON } from "../lab/experiment.js";
import { exportLabPackage, recipeDigest } from "../lab/export/package.js";
import { generateWorld } from "../lab/worlds/index.js";

const [input,script,output]=process.argv.slice(2);
assert(input && script && output,"Usage: node tools/lab-motion.js STUDY_DIR JIELLIUQ_LAB_FLIGHT_MJS NEW_OUTPUT");
const run=promisify(execFile);
const envelope=fileURLToPath(new URL("../lab/core/envelope.js",import.meta.url));
const version=(await recipeDigest()).digest;
const results=[];
const jobs=Number(process.env.LAB_JOBS??1);
assert(Number.isInteger(jobs) && jobs>=1 && jobs<=8,"LAB_JOBS is 1–8 concurrent Node processes");
await mkdir(output);
for (const [theme,method] of cases) {
  const arm=theme+"-"+method;
  const file=join(input,arm+".json");
  const record=await readFile(file,"utf8").catch(e=>{if(e.code!=="ENOENT") throw e;});
  if(!record) continue;
  const {rows,generator}=JSON.parse(record);
  assert.equal(version,generator,"Regenerate the study using this checkout");
  const samples=new Array(rows.length);
  const pending=rows.entries();
  async function worker() {
    for(const [index,row] of pending) {
      const {seed}=row, trial={theme,method,seed,motionQualified:false};
      samples[index]=trial;
      if (!row.generatorOk || !row.measured?.ok || row.hostProblems.length) {
        trial.skip="generation, geometry or host";
        continue;
      }
      const root=join(output,arm+"-"+seed),dir=join(root,"package"),out=join(root,"motion");
      try {
        await exportLabPackage(generateWorld(seed,{theme,method,params:row.params}),dir);
        await run(process.execPath,[resolve(script),dir,out,envelope]);
        const report=JSON.parse(await readFile(join(out,"probe.json")));
        assert.equal(report.manifestSha256,row.measured.manifestSha256,"World manifest drift");
        assert.equal(report.motionQualified,false);
        const release=report.samples.filter(t=>t.released!==undefined);
        const transfers=report.samples.filter(t=>t.target);
        const drop=report.samples.find(t=>t.id==="drop");
        Object.assign(trial,{manifest:report.manifestSha256,kernel:report.source,
          captured:release.filter(t=>t.firstGlideTick!=null).length,
          released:release.filter(t=>t.released).length,attempts:release.length,
          recovered:drop.recovered && drop.clear,transfers:transfers.length,
          reached:transfers.filter(t=>t.reached).length,
          blocked:report.samples.filter(t=>t.blocked).map(t=>t.id),
          uncertain:report.samples.filter(t=>!t.clear && !t.blocked).map(t=>t.id)});
      } catch (e) {
        trial.error=e.message;
        console.error(arm,seed,e.message);
      }
    }
  }
  await Promise.all(Array.from({length:jobs},worker));
  await writeJSON(join(output,arm+".json"),samples);
  const sum=key=>samples.reduce((total,x)=>total+Number(x[key]??0),0);
  const summary={theme,method,seeds:samples.length,probed:samples.filter(s=>s.manifest).length,
    errors:samples.filter(s=>s.error).length,captured:sum("captured"),released:sum("released"),attempts:sum("attempts"),
    recovered:sum("recovered"),transfers:sum("transfers"),reached:sum("reached"),
    blocked:samples.flatMap(s=>s.blocked??[]).length,uncertain:samples.flatMap(s=>s.uncertain??[]).length};
  console.log(JSON.stringify(summary));
  results.push(summary);
}
assert(results.length,"No matching study records");
await writeJSON(join(output,"summary.json"),results);
if (results.some(r=>r.errors)) process.exitCode=1;
