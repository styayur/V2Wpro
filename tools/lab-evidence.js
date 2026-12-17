// Join by exact manifest digest. Geometry, stock probes and Legacy browser runs
// stay distinct. Raw replays and the per-seed CSV belong outside the checkout.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { cases, comparison, holdout, writeJSON } from "../lab/experiment.js";
import { DescriptorArchive } from "../lab/core/archive.js";
import { recipeDigest } from "../lab/export/package.js";

const [root,out,...flights]=process.argv.slice(2);
assert(out,"Usage: node tools/lab-evidence.js STUDY_ROOT NEW_DIR [FLIGHT_JSON ...]");
await mkdir(out);
const read=async (...p)=>JSON.parse(await readFile(join(...p),"utf8"));
const atlas=JSON.parse(await readFile(new URL("../lab/experiments/atlas.json",import.meta.url)));
const include=new Set(atlas.map(e=>e.manifest));
const game=new Map();
for(const file of flights) {
  const report=await read(file);
  assert.deepEqual(report.errors,[]);
  assert.equal(report.human,null);
  for(const r of report.runs.filter(r=>r.flights.length)) {
    assert.equal(r.engine,"legacy");
    const current=game.get(r.hash)??[];
    for(const {kind,target,trace,wings,inputs} of r.flights) {
      const hits=trace.filter(t=>t.id===target && t.phase==="GLIDING").length;
      const coverage=trace.every((t,i)=>t.tick===12*i && t.covered && !t.buffering && t.wings===3);
      const free=kind!=="excursion" || (trace.some(t=>t.phase==="FLIGHT" && t.d>20) && trace.at(-1).phase==="GLIDING");
      const detour=kind!=="return" || (trace.filter(t=>t.id==="mesa-8" && t.phase==="GLIDING").length>=5 &&
        trace.some(t=>t.id==="span-e1" && t.phase==="GLIDING") && trace.at(-1).phase==="FLIGHT");
      current.push({kind,target,capture:inputs.findIndex(i=>i.surface==="capture")*12,
        player:coverage && free && detour && hits>=5 && trace.every(t=>!t.shield),shield:trace.at(-1).shield,
        wingImpacts:wings.reduce((n,w)=>n+w.impacts,0)});
    }
    game.set(r.hash,current);
    include.add(r.hash);
  }
}
const generator=(await recipeDigest()).digest;
const selected={},records=[],kernels=new Set();
const csv=["stage,theme,method,seed,manifest,eligible,captured,released,attempts,recovered,reached,transfers,blocked,uncertain,completeProbes,motionQualified,legacyFlights,playerChecks,wingImpacts,human"];
for(const phase of ["expand","holdout"]) for(const [theme,method] of cases) {
  const arm=theme+"-"+method;
  const study=await read(root,phase,arm+".json");
  const folder=join(root,"ordered-"+phase);
  const samples=await read(folder,arm+".json");
  assert.equal(study.generator,generator);
  assert.deepEqual(samples.map(s=>s.seed),phase==="expand"?comparison(100):holdout);
  const valid=[], screened=new DescriptorArchive();
  const speedFailures={};
  let eligible=0,complete=0,both=0,eliteComplete=0,probeCount=0;
  const elites=new Set(study.archive.entries.map(e=>e.seed));
  for(const [i,s] of samples.entries()) {
    const row=study.rows[i];
    assert.equal(row.seed,s.seed);
    assert.equal(s.motionQualified,false);
    assert(!s.error && !s.skip,"Incomplete motion study for "+arm+" "+s.seed);
    assert.equal(s.manifest,row.measured.manifestSha256);
    kernels.add(s.kernel);
    const {manifest,seed,attempts,captured,released,recovered,reached,transfers,blocked,uncertain}=s;
    const all=attempts===8 && released===8 && recovered && transfers>0 && reached===transfers &&
      !blocked.length && !uncertain.length;
    if(row.eligible) eligible++;
    if(all) {
      complete++;
      if(elites.has(seed)) eliteComplete++;
      if(row.eligible) {
        both++;
        valid.push(seed);
        if(phase==="expand") screened.add({seed,descriptor:row.descriptor,passes:true,measured:{ok:true},manifest});
      }
    }
    const dir=join(folder,arm+"-"+seed,"motion");
    const probe=await read(dir,"probe.json");
    assert.equal(probe.manifestSha256,manifest);
    assert.equal(probe.source,s.kernel);
    assert.equal(probe.samples.length,attempts+transfers+1);
    probeCount+=probe.samples.length;
    for(const t of probe.samples) if(t.released===false) speedFailures[t.id]=(speedFailures[t.id]??0)+1;
    const runs=game.get(manifest);
    if(!selected[manifest]) {
      const stops=[];
      for(const id of [...blocked,...uncertain]) {
        const {observations}=await read(dir,id+".json");
        const {position:p,tick}=observations.at(-1);
        stops.push({id,tick,blocked:blocked.includes(id),point:[p.x,p.y,p.z].map(n=>Number(n.toFixed(3)))});
      }
      selected[manifest]={phase,theme,methods:[method],seed,captured,released,recovered,reached,transfers,stops};
    } else {
      const other=selected[manifest];
      assert.deepEqual([other.phase,other.theme,other.seed,other.captured,other.released,other.recovered,
        other.reached,other.transfers,other.stops.map(t=>t.id)],
        [phase,theme,seed,captured,released,recovered,reached,transfers,[...blocked,...uncertain]]);
      other.methods.push(method);
    }
    csv.push([phase,theme,method,seed,manifest,row.eligible,captured,released,attempts,recovered,reached,transfers,
      blocked.join("|"),uncertain.join("|"),all,false,runs?.length,runs?.filter(f=>f.player).length,
      runs?.reduce((n,r)=>n+r.wingImpacts,0),""].join(","));
  }
  const summary=(await read(folder,"summary.json")).find(s=>s.theme===theme && s.method===method);
  const cells=screened.entries().map(({seed,descriptor:d,id,score,manifest})=>({
    seed,cell:id,score,manifest,cycles:d.cycles,branchNodes:d.branchNodes,heightRangeM:d.heightRangeM
  }));
  records.push({phase,...summary,probeCount,eligible,complete,eligibleAndComplete:both,
    ...(phase==="expand"?{cells}:{}),
    elites:elites.size,eliteComplete,speedFailures,screenedSeeds:valid});
}
assert.equal(kernels.size,1);
for(const key of include) assert(selected[key],"Unmatched or stale package "+key);
const kernel=[...kernels][0], identities={};
for (const {phase,methods} of Object.values(selected)) {
  const row=identities[phase]??={distinct:0,overlap:{}};
  row.distinct++;
  const k=methods.join("/");
  if(methods.length>1) row.overlap[k]=(row.overlap[k]??0)+1;
}
// One line per unique package keeps the complete index small and reviewable.
const header=JSON.stringify({generator,kernel,attempts:8,qualified:false,human:null,game:Object.fromEntries(game)},null,2);
const lines=Object.entries(selected).map(([key,value])=>'    "' + key + '": ' + JSON.stringify(value));
await writeFile(join(out,"feedback.json"),header.slice(0,-2)+',\n  "selected": {\n'+lines.join(",\n")+'\n  }\n}\n',{flag:"wx"});
await writeJSON(join(out,"motion.json"),{generator,kernel,identities,records});
await writeFile(join(out,"validation.csv"),csv.join("\n")+"\n",{flag:"wx"});
console.table(records.map(({phase,theme,method,probeCount,complete,eligibleAndComplete,eliteComplete})=>
  ({phase,theme,method,probeCount,complete,eligibleAndComplete,eliteComplete})));
