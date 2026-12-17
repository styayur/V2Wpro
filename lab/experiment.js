import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir, cpus } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { generateWorld } from "./worlds/index.js";
import { screenWorld } from "./core/screen.js";
import { layoutKey } from "./core/topology.js";
import { describeSkeleton, describeWorld } from "./core/descriptors.js";
import { DescriptorArchive } from "./core/archive.js";
import { checkHostProfile, exportLabPackage, recipeDigest } from "./export/package.js";
import { measureLabPackage } from "./export/measure.js";

export const comparison = n => Array.from({length:n},(_,i) => 1000 + 7919*i);
export const holdout = Array.from({length:10},(_,i) => 170000003 + 104729*i);
export const cases = [
  ["silk-expanse","grammar"], ["silk-expanse","adaptive"], ["silk-expanse","lsystem"],
  ["silk-expanse","ridge"], ["silk-expanse","search"],
  ["luminous-subterra","lsystem"], ["celestial-archipelago","ridge"],
];
const round = n => Math.round(n*1000)/1000;
const hash = s => createHash("sha256").update(s).digest("hex");

export async function inspectWorld(world,dir,seen=new Map()) {
  const descriptor = describeWorld(world,describeSkeleton(world.skeleton));
  const s = screenWorld(world,{descriptor,seen});
  const hostProblems=checkHostProfile(world);
  const row = {seed:world.seed,generatorOk:s.generatorOk,violations:s.violations,
    topology:s.topology,coarseLayout:hash(s.topology+"|"+layoutKey(world.skeleton,40)),
    duplicateOf:s.duplicateOf,reasons:s.reasons,passes:s.passes,descriptor,params:world.skeleton.params,
    generation:world.skeleton.generation,hostProblems,measured:null,motion:null,game:null,human:null};
  if (dir) {
    const start=performance.now();
    try {
      const exported=await exportLabPackage(world,dir);
      const manifest=JSON.parse(await readFile(join(dir,"manifest.json")));
      const bytes=manifest.assets.reduce((n,a)=>n+a.byteLength,0);
      descriptor.resources.bytes=bytes;
      hostProblems.push(...exported.hostProblems.filter(p=>!hostProblems.includes(p)));
      const m=await measureLabPackage(dir);
      const minClearanceM=Math.min(...m.routes.map(r=>r.minimumClearanceM));
      row.measured={ok:m.ok,manifestSha256:m.manifestSha256,problems:m.problems,warnings:m.warnings,
        spawnClearanceM:m.spawnClearanceM,minClearanceM,routes:m.routes};
      descriptor.clearance={minClearanceM,spawnClearanceM:m.spawnClearanceM};
      row.assets=Object.fromEntries(manifest.assets.map(a=>[a.role,a.sha256]));
    } catch(error) {
      row.measured={ok:false,problems:[error.message],warnings:[]};
    }
    row.measureMs=round(performance.now()-start);
  }
  row.eligible=s.passes && !hostProblems.length && row.measured?.ok===true && !row.measured.warnings.length;
  return row;
}

export async function sweep({theme,method,seeds,measure=true,work=tmpdir(),params={}}) {
  const archive=new DescriptorArchive(),seen=new Map(),near=new Map(),rows=[];
  await mkdir(work,{recursive:true});
  for(const seed of seeds) {
    const temp=measure ? await mkdtemp(join(work,"lab-")) : null;
    const start=performance.now();
    try {
      const world=generateWorld(seed,{theme,method,params});
      const buildMs=round(performance.now()-start);
      const row=await inspectWorld(world,temp && join(temp,"package"),seen);
      row.buildMs=buildMs;
      row.nearOf=near.get(row.coarseLayout)??null;
      if(row.generatorOk && row.nearOf===null) near.set(row.coarseLayout,seed);
      if(row.eligible) archive.add({seed,method,theme:world.id,passes:row.passes,
        descriptor:row.descriptor,measured:{ok:true,minClearanceM:row.measured.minClearanceM}});
      rows.push(row);
    } catch(e) {
      rows.push({seed,generatorOk:false,buildMs:round(performance.now()-start),error:e.message});
    } finally {
      if(temp) await rm(temp,{recursive:true,force:true});
    }
  }
  const valid=rows.filter(r=>r.generatorOk);
  const count=pred=>rows.filter(pred).length;
  const mean=pick=>valid.length?round(valid.reduce((s,r)=>s+pick(r),0)/valid.length):null;
  const {filled,total,fraction}=archive.coverage;
  const eligible=count(r=>r.eligible);
  const summary={seeds:seeds.length,built:count(r=>r.descriptor),generatorValid:valid.length,
    topologies:new Set(valid.map(r=>r.topology)).size,duplicates:count(r=>r.duplicateOf!=null),
    near:count(r=>r.nearOf!=null && r.duplicateOf==null),passedScreening:count(r=>r.passes),
    measured:count(r=>r.measured),measuredOk:count(r=>r.measured?.ok),eligible,
    archiveCells:filled,archiveCoverage:fraction,maxPossibleCoverage:Math.min(total,eligible)/total,
    meanBuildMs:mean(r=>r.buildMs),meanEdges:mean(r=>r.descriptor.edges),meanCycles:mean(r=>r.descriptor.cycles),
    meanRuns:mean(r=>r.descriptor.runs.count),meanReliefM:mean(r=>r.descriptor.heightRangeM),
    meanLengthM:mean(r=>r.descriptor.totalLengthM),meanTriangles:mean(r=>r.descriptor.resources.triangles),
    meanBranches:mean(r=>r.descriptor.branchNodes)};
  return {generator:(await recipeDigest()).digest,environment:{node:process.version,platform:process.platform,
    arch:process.arch,cpu:cpus()[0].model},theme,method,seeds,params,summary,rows,archive:archive.toJSON()};
}

export const writeJSON=(path,data)=>writeFile(path,JSON.stringify(data,null,2)+"\n",{flag:"wx"});
