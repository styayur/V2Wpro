// The three study folders retain full diagnostics outside Git. The compact
// atlas includes both tested examples and independently selected cell elites.
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cases,comparison,holdout,writeJSON } from "../lab/experiment.js";
import { recipeDigest } from "../lab/export/package.js";
import { generateWorld } from "../lab/worlds/index.js";
import assert from "node:assert/strict";

const [root,out]=process.argv.slice(2);
assert(out,"Usage: node tools/lab-report.js STUDY_ROOT NEW_OUTPUT");
await mkdir(out);
const read=async (phase,file)=>JSON.parse(await readFile(join(root,phase,file+".json"),"utf8"));
const generator=(await recipeDigest()).digest,atlas=[],records=[];
const names={"silk-expanse":"丝域","celestial-archipelago":"天穹群岛","luminous-subterra":"光脉地窟"};
const csv=["stage,theme,method,seed,buildMs,measurementMs,built,valid,geometry,host,eligible,topology,repeat,near,edges,nodes,cycles,branches,runs,reliefM,lengthM,p90Curvature,minClearanceM,assetsBytes,reason,manifestSha256"];
const oldKey=g=>[g.edges.length,g.nodes.length,g.nodes.map(n=>n.degree).sort().join(""),g.edges.map(e=>e.kind).sort().join(",")].join("|");
for(const [theme,method] of cases) {
  const arm=theme+"-"+method;
  let reference;
  for(const phase of ["pilot","expand","holdout"]) {
    const {summary,environment,rows,archive,seeds,generator:version}=await read(phase,arm);
    assert.equal(version,generator);
    assert.deepEqual(seeds,phase==="holdout"?holdout:comparison(phase==="pilot"?10:100));
    if(phase==="pilot") reference=rows;
    if(phase==="expand") assert.deepEqual(rows.slice(0,10).map(r=>r.assets),reference.map(r=>r.assets));
    const old=new Map(),classes=new Map(),rejects={},incorrect=[];
    for(const row of rows) {
      const {seed,descriptor:d={},measured:m,topology}=row;
      if(!classes.has(topology)) classes.set(topology,classes.size);
      if(phase==="expand" && method==="grammar") {
        const key=oldKey(generateWorld(seed).skeleton);
        const first=old.get(key);
        if(!first) old.set(key,row);
        else if(first.topology!==topology) incorrect.push([first.seed,seed]);
      }
      for (const [k,n] of Object.entries(d.rejections??{})) if (typeof n==="number") rejects[k]=(rejects[k]??0)+n;
      csv.push([phase,theme,method,seed,row.buildMs,row.measureMs,!!row.descriptor,row.generatorOk,m?.ok,
        row.hostProblems?.length===0,row.eligible,classes.get(topology),row.duplicateOf,row.nearOf,
        d.edges,d.nodes,d.cycles,d.branchNodes,d.runs?.count,d.heightRangeM,d.totalLengthM,d.curvature?.p90,
        m?.minClearanceM,d.resources?.bytes,row.reasons?.join("|"),m?.manifestSha256].join(","));
    }
    for (const e of archive.entries) assert(rows.find(r=>r.seed===e.seed)?.eligible);
    if (phase==="expand") {
      const elites=archive.entries;
      const representative=method==="grammar"?72271:theme!=="silk-expanse"?16838:undefined;
      const choices=[representative,elites[0]?.seed,elites.slice().sort((a,b)=>b.descriptor.heightRangeM-a.descriptor.heightRangeM)[0]?.seed];
      for (const seed of new Set(choices.filter(s=>s!==undefined))) {
        const row=rows.find(r=>r.seed===seed),d=row.descriptor;
        assert(row.eligible);
        atlas.push({name:names[theme],theme,method,seed,cycles:d.cycles,branchNodes:d.branchNodes,
          heightRangeM:d.heightRangeM,runs:d.runs.count,cell:elites.find(e=>e.seed===seed)?.id??null,
          manifest:row.measured.manifestSha256});
      }
    }
    records.push({phase,theme,method,...summary,rejects,screenFailures:rows.filter(r=>!r.eligible).map(r=>r.seed),
      ...(phase==="expand"&&method==="grammar"?{oldKeyFalseMatches:incorrect}:{}),environment});
  }
}
atlas.sort((a,b)=>Number(b.seed===16838)-Number(a.seed===16838));
await writeJSON(join(out,"atlas.json"),atlas);
await writeJSON(join(out,"study.json"),{generator,records});
await writeFile(join(out,"seeds.csv"),csv.join("\n")+"\n");
console.log("Records",csv.length-1,"atlas",atlas.length);
