import Ajv from "ajv";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, open, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import schema from "../schema/hybrid-world-1.json" with {type:"json"};
import { inspectPackedGlb } from "./assets.js";
import { verticalCore } from "./metropolis.js";

const check = new Ajv().compile(schema);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
function vectorDigest(values) {
  const data=Buffer.alloc(8*values.length);
  values.forEach((n,i)=>{ demand(Number.isFinite(n),"Nonfinite identity"); data.writeDoubleLE(n===0?0:n,i*8); });
  return hash(data);
}
const types = {
  mesh:["glb","model/gltf-binary"], collision:["glb","model/gltf-binary"],
  splat:["splat","application/octet-stream"], motion:["json","application/json"],
  structure:["json","application/json"], semantic:["json","application/json"],
};
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const within=(point,bounds)=>point.every((v,i)=>v>=bounds.min[i] && v<=bounds.max[i]);
const covers=(outer,inner)=>within(inner.min,outer)&&within(inner.max,outer);
function demand(value,message) { if (!value) throw Error(message); }
function byId(items) {
  const table=new Map(items.map(v=>[v.id,v]));
  demand(table.size===items.length,"Duplicate ID");
  return table;
}

export function validateHybridManifest(world) {
  demand(check(world),"Invalid hybrid manifest: "+JSON.stringify(check.errors));
  const assets=byId(world.assets), chunks=byId(world.chunks), regions=byId(world.regions);
  const roles=new Set(), linked=new Set(), owners=new Set(), seen=new Set(), visiting=new Set();
  function dependencies(id) {
    demand(assets.has(id) && !visiting.has(id),"Missing or cyclic dependency: "+id);
    if (seen.has(id)) return;
    visiting.add(id);
    for (const dep of assets.get(id).dependencies) {
      demand(!assets.get(id).required || assets.get(dep)?.required,"Required asset depends on optional asset");
      dependencies(dep);
    }
    visiting.delete(id); seen.add(id);
  }
  for (const asset of assets.values()) {
    const [ext,mime]=types[asset.role];
    demand(asset.uri==="assets/"+asset.sha256+"."+ext && asset.mimeType===mime,"Resource path or MIME mismatch");
    demand(asset.required===(asset.role!=="splat"),"Unexpected resource availability");
    demand(within(asset.bounds.min,asset.bounds),"Invalid asset bounds");
    demand(!roles.has(asset.role),"Phase 1 admits one resource per role");
    roles.add(asset.role); dependencies(asset.id);
  }
  for (const key of ["mesh","collision","motion","semantic","structure"]) demand(roles.has(key),"Missing "+key);
  for (const region of regions.values()) for (const id of region.chunks) {
    const chunk=chunks.get(id);
    demand(chunk?.regionId===region.id && !owners.has(id) && covers(region.bounds,chunk.bounds),"Invalid chunk ownership or bounds");
    owners.add(id);
  }
  for (const chunk of chunks.values()) for (const id of chunk.assetIds) {
    demand(assets.has(id) && covers(chunk.bounds,assets.get(id).bounds),"Invalid chunk asset or bounds: "+id);
    linked.add(id);
  }
  demand(chunks.size===1 && owners.size===chunks.size && linked.size===assets.size,"Invalid finite district coverage");
  demand(within(world.spawn.position,world.chunks[0].bounds) && world.spawn.position.some((n,i)=>n!==world.spawn.toward[i]),"Invalid spawn");
  return world;
}

function vector(value) {
  return Array.isArray(value) && value.length===3 && value.every(n=>Number.isFinite(n)&&Math.abs(n)<=12000);
}
function validId(s) { return typeof s==="string" && /^[a-z][a-z0-9-]{0,63}$/.test(s); }
function records(rows,max) {
  demand(Array.isArray(rows)&&rows.length>0&&rows.length<=max&&rows.every(r=>r&&validId(r.id)),"Invalid record table");
  return byId(rows);
}
function inspectSplat(bytes,bounds) {
  demand(bytes.length%32===0,"Partial splat record");
  for(let offset=0;offset<bytes.length;offset+=32) {
    const point=[0,4,8].map(i=>bytes.readFloatLE(offset+i));
    const scale=[12,16,20].map(i=>bytes.readFloatLE(offset+i));
    demand(vector(point)&&within(point,bounds)&&scale.every(s=>s>0 && s<=12000),"Invalid splat position or scale");
    demand(![28,29,30,31].every(i=>bytes[offset+i]===128),"Invalid splat quaternion");
  }
}

/** Read and hash first, then inspect those same bytes. Omitted optional resources are explicit in the result. */
export async function verifyHybridPackage(directory,{includeSplats=true,reproduce=false}={}) {
  const base=await realpath(directory);
  async function readLocal(uri,max,expected) {
    const file=await realpath(path.join(base,uri));
    const relative=path.relative(base,file);
    demand(relative && relative!==".." && !relative.startsWith(".."+path.sep) && !path.isAbsolute(relative),"Package path escapes root");
    const handle=await open(file,"r");
    try {
      const info=await handle.stat();
      demand(info.isFile() && info.size<=max && (expected===undefined || info.size===expected),"Resource byte length mismatch");
      const bytes=Buffer.alloc(info.size);
      let offset=0;
      while(offset<bytes.length) {
        const {bytesRead}=await handle.read(bytes,offset,bytes.length-offset,offset);
        demand(bytesRead>0,"Resource changed during read"); offset+=bytesRead;
      }
      demand((await handle.stat()).size===info.size,"Resource changed during read");
      return bytes;
    } finally { await handle.close(); }
  }
  const world=validateHybridManifest(JSON.parse(await readLocal("manifest.json",256*1024)));
  const surfaces=new Set(), routes=[], verified=[], omitted=[], triangles={};
  for (const asset of world.assets) {
    if (asset.role==="splat" && !includeSplats) {omitted.push(asset.id); continue;}
    const bytes=await readLocal(asset.uri,asset.byteLength,asset.byteLength);
    demand(hash(bytes)===asset.sha256,"Resource digest mismatch: "+asset.id);
    if (asset.role==="mesh" || asset.role==="collision") {
      const geometry=inspectPackedGlb(bytes);
      demand(geometry.bounds && covers(asset.bounds,geometry.bounds),"GLB escapes declared bounds");
      triangles[asset.role]=geometry.triangles;
      for (const unit of geometry.units) {
        const extras=geometry.document.nodes[unit.node].extras;
        if(asset.role==="mesh") demand(extras?.skimmerRole==="DECORATION","Visual mesh has physics role");
        else {
          demand(["SURFACE","OBSTACLE"].includes(extras?.skimmerRole) && validId(extras.surfaceId) &&
            !surfaces.has(extras.surfaceId),"Missing or duplicate physical surface identity");
          surfaces.add(extras.surfaceId);
        }
      }
    } else if(asset.role==="splat") inspectSplat(bytes,asset.bounds);
    else {
      const item=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
      demand(item.version===1,"Unknown metadata version");
      if (asset.role==="motion") {
        demand(item.format==="v2w-static-routes","Unknown motion format");
        for(const route of records(item.routes,128).values()) {
          demand(validId(route.surfaceId)&&Array.isArray(route.points)&&route.points.length>=2&&route.points.length<=4096&&
            route.points.every(p=>vector(p)&&within(p,asset.bounds)),"Malformed route");
          routes.push(route);
        }
      } else if(asset.role==="semantic") {
        demand(item.format==="v2w-city-semantics","Unknown semantic format");
        for(const a of records(item.anchors,256).values()) demand(vector(a.position) && within(a.position,asset.bounds) &&
          ["district","surface","landmark","route","socket","escape"].includes(a.kind) &&
          Array.isArray(a.capabilities)&&a.capabilities.length>0&&a.capabilities.length<=5&&
          a.capabilities.every(c=>["observe","guide","scout","glide","release"].includes(c)),"Invalid semantic anchor");
      } else {
        demand(item.format==="v2w-urban-structure","Unknown structural format");
        for(const district of records(item.districts,32).values()) {
          demand(world.regions.some(r=>r.id===district.id),"Unknown structural district");
          for(const b of records(district.buildings,256).values()) demand(vector(b.position)&&within(b.position,asset.bounds)&&validId(b.kind),"Invalid building");
        }
      }
    }
    verified.push(asset.id);
  }
  demand(routes.every(route=>surfaces.has(route.surfaceId)),"Route references missing physical surface");
  if(reproduce) {
    const expected=await compilePackage(world.seed,world.worldId);
    const changed=expected.assets.filter((asset,i)=>!isDeepStrictEqual(asset,world.assets[i]));
    demand(isDeepStrictEqual(world,expected.manifest),"Manifest or provenance differs from the local recipe: "+
      changed.map(a=>a.role+" expected "+a.sha256).join(", "));
  }
  const collision=world.assets.find(a=>a.role==="collision"), motion=world.assets.find(a=>a.role==="motion");
  const observedBinding={worldId:world.worldId,worldVersion:world.worldVersion,seed:world.seed,
    collisionSha256:collision.sha256,motionSha256:motion.sha256,transformSha256:vectorDigest(collision.transform),
    spawnSha256:vectorDigest([...world.spawn.position,...world.spawn.toward])};
  return {worldId:world.worldId,seed:world.seed,verified,omitted,observedBinding,triangles,
    provenance:reproduce?"reproduced-local-recipe":"declared",
    surfaceCount:surfaces.size,routeCount:routes.length};
}

async function compilePackage(seed,worldId="kinetic-metropolis") {
  const canyon=worldId==="verdant-abyss";
  demand(canyon || worldId==="kinetic-metropolis","Unknown world recipe");
  const {spawn,resources}=canyon ? (await import("./verdant-abyss.js")).verdantAbyss(seed) : verticalCore(seed);
  const recipeFiles=canyon ? ["verdant-abyss.js","abyss-art.js","abyss-texture.js","glb-writer.js"] : ["metropolis.js","district-art.js"];
  const code=await Promise.all(recipeFiles.map(async name=>[name,(await readFile(new URL(name,import.meta.url),"utf8")).replaceAll("\r\n","\n")]));
  const source="V2Wpro/src/{"+recipeFiles.map(s=>s.slice(0,-3)).join(",")+"}.js@sha256:"+hash(JSON.stringify(code));
  const assets=resources.map(({id,role,bytes,bounds})=>{
    const [ext,mimeType]=types[role],sha256=hash(bytes);
    return {id,role,uri:"assets/"+sha256+"."+ext,sha256,byteLength:bytes.length,mimeType,
      required:role!=="splat",bounds,transform:identity,source,license:"MIT",
      dependencies:["motion","semantic"].includes(role)?[resources.find(a=>a.role==="collision").id]:[],lod:0,geometricError:0};
  });
  const bounds={min:[0,1,2].map(i=>Math.min(...assets.map(a=>a.bounds.min[i]))),
    max:[0,1,2].map(i=>Math.max(...assets.map(a=>a.bounds.max[i])))};
  const region=canyon ? worldId:"vertical-core", chunk=region+"-base";
  const manifest={format:"v2w-hybrid-world",version:1,worldId,worldVersion:"1.0.0",seed,
    generator:{name:"V2Wpro",version:canyon?"0.7.0-alpha.1":"0.7.0-dev.1"},coordinateFrame:{units:"meters",up:"Y",handedness:"right"},
    spawn,regions:[{id:region,bounds,chunks:[chunk]}],
    chunks:[{id:chunk,regionId:region,bounds,assetIds:assets.map(a=>a.id),lod:0,geometricError:0}],
    assets,motion:{profile:"stock",required:["static-surface"]}};
  validateHybridManifest(manifest);
  return {manifest,assets,resources};
}

export async function exportHybridPackage(seed,directory,worldId) {
  const {manifest,assets,resources}=await compilePackage(seed,worldId);
  const output=path.resolve(directory);
  await mkdir(path.dirname(output),{recursive:true});
  const existing=await lstat(output).catch(error=>{if(error.code!=="ENOENT")throw error;});
  demand(!existing,"Package destination already exists");
  const staging=await mkdtemp(output+".staging-");
  try {
    await mkdir(path.join(staging,"assets"));
    for (const [i,a] of assets.entries()) await writeFile(path.join(staging,a.uri),resources[i].bytes,{flag:"wx"});
    await writeFile(path.join(staging,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
    const report=await verifyHybridPackage(staging);
    await rename(staging,output);
    return report;
  } finally { await rm(staging,{recursive:true,force:true}); }
}
