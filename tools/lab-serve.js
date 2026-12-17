import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { generateWorld, THEMES } from "../lab/worlds/index.js";
import { METHODS } from "../lab/core/methods.js";
import { inspectWorld } from "../lab/experiment.js";
import { packageZip } from "../lab/viewer/zip.js";

const viewer=new URL("../lab/viewer/",import.meta.url);
async function bake(query) {
  const theme=query.get("theme"),method=query.get("method");
  if (!Object.hasOwn(THEMES,theme) || !METHODS.includes(method)) throw Error("Unknown generator");
  const seed=query.get("seed"),target=query.get("edges");
  if (!/^\d{1,10}$/.test(seed??"") || (target && !/^\d{1,2}$/.test(target))) throw Error("Invalid seed or size");
  const params=target?{targetEdges:Number(target)}:{};
  const start=performance.now(), w=generateWorld(Number(seed),{theme,method,params});
  const buildMs=performance.now()-start;
  const temp=await mkdtemp(join(tmpdir(),"morphogenesis-view-"));
  try {
    const dir=join(temp,"world");
    const row=await inspectWorld(w,dir);
    if (!row.assets) throw Error(row.measured.problems.join(" "));
    const raw=await readFile(join(dir,"manifest.json"));
    const manifest=JSON.parse(raw);
    const files=new Map([["manifest.json",raw]]),resources={};
    for (const a of manifest.assets) {
      resources[a.role]=await readFile(join(dir,a.uri));
      files.set(a.uri,resources[a.role]);
    }
    const id=row.measured.manifestSha256;
    const json={id,theme,method,seed:w.seed,name:w.name,buildMs,row,spawn:w.spawn,routes:w.routes,
      nodes:w.skeleton.nodes.map(({p,degree})=>({p,degree})),landmarks:w.landmarks};
    return {json,files,mesh:resources.mesh,collision:resources.collision};
  } finally { await rm(temp,{recursive:true,force:true}); }
}

export async function serve(port=4390) {
  const cache=new Map();
  const js=(await build({entryPoints:[fileURLToPath(new URL("view.js",viewer))],
    bundle:true,format:"esm",write:false,minify:true})).outputFiles[0].contents;
  const html=await readFile(new URL("index.html",viewer));
  const load=async file=>JSON.parse(await readFile(new URL("../experiments/"+file+".json",viewer),"utf8"));
  const references=await load("atlas"), motion=await load("motion");
  const screened=motion.records.filter(r=>r.phase==="expand").flatMap(r=>
    r.cells.map(cell=>({...cell,theme:r.theme,method:r.method,
      name:references.find(e=>e.theme===r.theme).name})));
  const archive=JSON.stringify({references,screened});
  const {selected,game,attempts,qualified,kernel}=await load("feedback");
  const history=id=>{
    const prior=selected[id];
    if(!prior) return null;
    const {stops}=prior;
    return {motion:{...prior,kernel,qualified,attempts,
      blocked:stops.filter(s=>s.blocked).map(s=>s.id),uncertain:stops.filter(s=>!s.blocked).map(s=>s.id)},
      game:game[id]??null};
  };
  let active=0;
  const server=createServer(async(req,res)=>{
    const send=(status,type,body)=>{
      res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
      res.end(body);
    };
    const error=(status,msg)=>send(status,"text/plain; charset=utf-8",msg);
    if (req.method!=="GET" || req.headers.host!=="127.0.0.1:"+server.address().port ||
      ![undefined,"none","same-origin"].includes(req.headers["sec-fetch-site"])) return error(403,"Loopback only");
    if (!req.url?.startsWith("/") || req.url.startsWith("//")) return error(400,"Invalid request");
    const {pathname,searchParams}=new URL("http://127.0.0.1"+req.url);
    if (pathname==="/") return send(200,"text/html; charset=utf-8",html);
    if (pathname==="/view.js") return send(200,"text/javascript",js);
    if (pathname==="/atlas") return send(200,"application/json",archive);
    if (pathname==="/world") {
      if (active>=3) return error(429,"Busy");
      active++;
      try {
        const result=await bake(searchParams);
        Object.assign(result.json.row,history(result.json.id));
        cache.delete(result.json.id);
        cache.set(result.json.id,result);
        while(cache.size>5) cache.delete(cache.keys().next().value);
        return send(200,"application/json",JSON.stringify(result.json));
      } catch(e) {return error(400,e.message);}
      finally {active--;}
    }
    const match=pathname.match(/^\/([a-f0-9]{64})\/(mesh|collision|hybrid)$/);
    const pack=match && cache.get(match[1]);
    if (!pack) return error(404,"Rebuild the preview");
    if (match[2]==="hybrid") return send(200,"application/zip",packageZip(pack.files));
    return send(200,"model/gltf-binary",pack[match[2]]);
  });
  await new Promise((ok,fail)=>server.once("error",fail).listen(port,"127.0.0.1",ok));
  return server;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const server=await serve(Number(process.argv[2]??4390));
  console.log("Morphogenesis Lab · http://127.0.0.1:"+server.address().port);
}
