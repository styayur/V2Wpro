import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DoubleSide, Raycaster, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { verifyHybridPackage } from "./hybrid-world.js";
import { collisionIndex } from "./mesh-clearance.js";

const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const hull=3.2;
function requireCheck(ok,reason) { if(!ok) throw Error(reason); }

// Independent readback of the exchanged GLB. Test continuous chord clearance
// against every solid, then cast onto the actual named support every <= 2.5 m.
export async function measureAbyss(directory,{reproduce=true}={}) {
  const file=path.join(directory,"manifest.json"), manifestBytes=await readFile(file);
  const integrity=await verifyHybridPackage(directory,{reproduce});
  const manifest=JSON.parse(manifestBytes);
  requireCheck(integrity.worldId==="verdant-abyss" && manifestBytes.equals(await readFile(file)),"Unexpected world");
  async function resource(role) {
    const asset=manifest.assets.find(a=>a.role===role);
    const bytes=await readFile(path.join(directory,asset.uri));
    requireCheck(sha(bytes)===asset.sha256,"Asset changed during readback");
    return bytes;
  }
  const glb=await resource("collision");
  const {scene}=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),"");
  scene.updateMatrixWorld(true);
  const solids=[],supports=new Map();
  scene.traverse(node=>{
    if(!node.isMesh) return;
    const {surfaceId,skimmerRole,collisionOnly}=node.userData;
    requireCheck(collisionOnly===true && node.name===surfaceId,"Invalid surface ownership");
    node.material.side=DoubleSide;
    solids.push({collision:node.geometry.clone().applyMatrix4(node.matrixWorld)});
    if(skimmerRole==="SURFACE") supports.set(surfaceId,node);
  });
  const index=collisionIndex(solids), down=new Vector3(0,-1,0);
  const spawn=manifest.spawn.position, spawnClearanceM=index.distance(spawn,spawn,30);
  requireCheck(spawnClearanceM>hull,"Unsafe entrance");
  const {routes}=JSON.parse(await resource("motion"));
  requireCheck(routes.length===2 && ["riftline","waterfall-veil"].every(id=>routes.some(route=>route.id===id)),
    "Missing flight line");
  const measurements=routes.map(({id,surfaceId,points})=>{
    const support=supports.get(surfaceId);
    requireCheck(support && points.length===179,"Missing route support or incomplete line");
    let minimumClearanceM=Infinity, worstChord, supportSamples=0, lengthM=0;
    for(let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i];
      requireCheck(a[2]===spawn[2]-5*(i-1) && b[2]===a[2]-5,"Invalid station spacing");
      const clearance=index.distance(a,b,30);
      requireCheck(clearance>hull,"Hull intersects "+id+" chord "+(i-1));
      if(clearance<minimumClearanceM) {minimumClearanceM=clearance;worstChord=i-1;}
      const start=new Vector3(...a), end=new Vector3(...b);
      const length=start.distanceTo(end), steps=Math.ceil(length/2.5);
      lengthM+=length;
      for(let j=i===1?0:1;j<=steps;j++) {
        const p=start.clone().lerp(end,j/steps);
        const [hit]=new Raycaster(p,down,0,7).intersectObject(support,false);
        requireCheck(hit && Math.abs(hit.distance-6)<0.001 && hit.face.normal.y>0.9,
          "No matching support beneath "+id+" chord "+(i-1));
        supportSamples++;
      }
    }
    return {id,surfaceId,lengthM,chords:points.length-1,supportSamples,minimumClearanceM,
      spareHullClearanceM:minimumClearanceM-hull,worstChord};
  });
  return {kind:"producer-geometry-qualification",manifestSha256:sha(manifestBytes),integrity,
    spawnClearanceM,bodyRadiusM:hull,measurements};
}
