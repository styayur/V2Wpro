// Reproduce the topology and cut comparisons. The cut detector is a
// reference algorithm, not ground truth. Do not tune on held-out items.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {brief,compileSemantic} from '../src/semantic.js';
import {verifySemantic} from '../src/semantic-study.js';
import {analyzeFile} from '../src/scene-input.js';

const sample='examples/toposemantics/acadia.mp4';
const stream=spawnSync(process.env.FFMPEG||'ffmpeg',['-nostdin','-hide_banner','-protocol_whitelist','pipe',
  '-f','mov','-i','pipe:0','-map','0:v:0','-vf',"select='gt(scene,0.18)',showinfo",'-t','36','-f','null','-'],
  {input:fs.readFileSync(sample),timeout:60000,maxBuffer:4e6});
assert.equal(stream.status,0,String(stream.stderr).slice(-260));
const reference=[...stream.stderr.toString().matchAll(/pts_time:\s*([0-9.]+)/g)].map(m=>Number(m[1]));
const film=analyzeFile(sample,8131,true);
const available=new Set(reference);
const comparison=film.shots.map(({start,key,end})=>{
  const nearest=[...available].sort((a,b)=>Math.abs(a-start)-Math.abs(b-start))[0];
  const match=Math.abs(nearest-start)<=.25?nearest:null;
  available.delete(match);
  return {start,key,end,match};
});
const a=brief('河流东岸一座塔');
const relation=a.relations.find(e=>e.relation==='east');
relation.gap=210;
const b=structuredClone(a);
b.relations.find(e=>e.relation==='east').relation='west';
const runs=[a,b].map(graph=>{
  const {project}=compileSemantic(graph);
  const {bindings,failures,triangles}=verifySemantic(project);
  assert.deepEqual(failures,[]);
  return {graph,triangles,tower:bindings.find(n=>n.id===relation.from)};
});
assert(runs[0].tower.minX>300&&runs[1].tower.maxX<0);
const report={reference,comparison,unmatched:[...available],inliers:film.measurements.reduce((n,v)=>n+v.inliers,0),runs};
fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
console.log('FFmpeg cuts',reference.length,'within 0.25 s',comparison.filter(p=>p.match!==null).length);
console.log(runs.map(v=>v.tower));
