// Exercise the actual builder in a second JS runtime, independent of the viewer server.
import { build } from "esbuild";
import { chromium, firefox } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { generateWorld } from "../lab/worlds/index.js";
import { compileLabPackage } from "../lab/export/package.js";

const [out,engine="chromium"]=process.argv.slice(2);
assert(out && ["chromium","firefox"].includes(engine),"Usage: node tools/lab-determinism.js NEW_FILE.json [chromium|firefox]");
const fixtures=JSON.parse(await readFile(new URL("../lab/experiments/fingerprints.json",import.meta.url)));
const script=await build({stdin:{resolveDir:fileURLToPath(new URL("../",import.meta.url)),contents:`
  import {generateWorld} from "./lab/worlds/index.js";
  import {encodeCollision,encodeVisual} from "./lab/export/glb.js";
  const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),
    n=>n.toString(16).padStart(2,"0")).join("");
  window.rebuild=async ({theme,method,seed})=>{
    const w=generateWorld(seed,{theme,method});
    const motion=JSON.stringify({format:"v2w-static-routes",version:1,routes:w.routes})+"\\n";
    return {mesh:await digest(encodeVisual(w.skins,w.materials).bytes),
      collision:await digest(encodeCollision(w.solids,w.anchors).bytes),
      motion:await digest(new TextEncoder().encode(motion))};
  };`},bundle:true,write:false});
const browser=await ({chromium,firefox})[engine].launch();
const report={os:process.platform,arch:process.arch,node:process.version,engine,browser:browser.version(),rows:[]};
try {
  const page=await browser.newPage();
  await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:"<!doctype html>"}));
  await page.goto("http://127.0.0.1/");
  await page.addScriptTag({content:script.outputFiles[0].text});
  for(const {theme,method,seed,assets} of fixtures) {
    const input={theme,method,seed};
    const browserHashes=await page.evaluate(p=>window.rebuild(p),input);
    const {manifest}=await compileLabPackage(generateWorld(seed,{theme,method}));
    const nodeHashes=Object.fromEntries(manifest.assets.map(a=>[a.role,a.sha256]));
    const mismatch=Object.keys(assets).filter(key=>nodeHashes[key]!==assets[key] ||
      (key in browserHashes && browserHashes[key]!==assets[key]));
    report.rows.push({...input,nodeHashes,browserHashes,mismatch});
  }
} finally {
  await browser.close();
  await writeFile(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
}
assert.equal(report.rows.length,fixtures.length);
assert.deepEqual(report.rows.filter(r=>r.mismatch.length).map(({theme,method,seed,mismatch})=>({theme,method,seed,mismatch})),[]);
console.log(report.rows.length,"fixtures matched",report.node,engine,report.browser);
