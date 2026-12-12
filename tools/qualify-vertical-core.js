import { readFile } from "node:fs/promises";
import path from "node:path";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { collisionIndex } from "../src/mesh-clearance.js";
import { verifyHybridPackage } from "../src/hybrid-world.js";

// Reopen the delivered physical GLB. Distances cover each chord of the
// declared path against every solid, including other decks and tower shells.
const dir=process.argv[2];
if (!dir) throw Error("Usage: node tools/qualify-vertical-core.js <package>");
const integrity=await verifyHybridPackage(dir);
const manifest=JSON.parse(await readFile(path.join(dir,"manifest.json")));
const bytes=async role=>readFile(path.join(dir,manifest.assets.find(a=>a.role===role).uri));
const geometry=await bytes("collision");
const {scene}=await new GLTFLoader().parseAsync(geometry.buffer.slice(geometry.byteOffset,geometry.byteOffset+geometry.byteLength),"");
scene.updateMatrixWorld(true);
const surfaces=[];
scene.traverse(node=>{
  if (node.isMesh) surfaces.push({collision:node.geometry.clone().applyMatrix4(node.matrixWorld)});
});
const bvh=collisionIndex(surfaces);
const {routes}=JSON.parse(await bytes("motion"));
const measurements=routes.map(({id,points})=>{
  let distance=Infinity,worstChord=0;
  for(let i=1;i<points.length;i++) {
    const clearance=bvh.distance(points[i-1],points[i],30);
    if(clearance<distance) {distance=clearance;worstChord=i-1;}
  }
  return {id,chords:points.length-1,minimumClearanceM:distance,worstChord};
});
const spawnClearanceM=bvh.distance(manifest.spawn.position,manifest.spawn.position,30);
const pass=spawnClearanceM>3.2 && measurements.every(row=>row.minimumClearanceM>3.2);
console.log(JSON.stringify({kind:"producer-geometry-qualification",integrity,spawnClearanceM,
  minimumHullClearanceM:3.2,measurements,pass},null,2));
if (!pass) process.exitCode=1;
