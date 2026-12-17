import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { cases, comparison, holdout, sweep, writeJSON } from "../lab/experiment.js";

const [stage,output,...chosen]=process.argv.slice(2);
if (!["pilot","expand","holdout"].includes(stage) || !output) throw Error(
  "Usage: node tools/lab-study.js pilot|expand|holdout NEW_DIR [theme/method ...]");
const selected=cases.filter(pair=>!chosen.length || chosen.includes(pair.join("/")));
if (!selected.length || (chosen.length && chosen.length!==selected.length)) throw Error("Unknown or repeated study arm");
await mkdir(output);
const seeds=stage==="holdout"?holdout:comparison(stage==="pilot"?10:100);
const summaries=[];
for (const [theme,method] of selected) {
  const record=await sweep({theme,method,seeds,work:output});
  await writeJSON(join(output,theme+"-"+method+".json"),record);
  console.log(theme,method,JSON.stringify(record.summary));
  summaries.push({theme,method,...record.summary});
}
await writeJSON(join(output,"summary.json"),summaries);
