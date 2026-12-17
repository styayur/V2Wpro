import { chromium } from "playwright";
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { serve } from "./lab-serve.js";
import { verifyHybridPackage } from "../src/hybrid-world.js";
import { measureLabPackage } from "../lab/export/measure.js";

const out=process.argv[2];
assert(out,"Usage: node tools/lab-browser.js NEW_DIR");
await mkdir(out);
const browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-webgl"]});
const server=await serve(0);
const report={browser:browser.version(),errors:[],snapshots:[]};
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on("pageerror",error=>report.errors.push(error.message));
  const url="http://127.0.0.1:"+server.address().port;
  const ready=async n=>{
    await page.waitForFunction(n=>document.querySelectorAll("canvas").length===n &&
      document.querySelector("#status").textContent.includes("已测量") && !document.querySelector("#generate").disabled,n);
    assert.deepEqual(report.errors,[]);
  };
  const capture=async name=>{
    await page.screenshot({path:join(out,name+".png")});
    report.snapshots.push(name);
  };
  await page.goto(url);
  await ready(1);
  await capture("overview");
  await page.fill("#compare","72271");
  await page.click("#generate");
  await ready(2);
  await page.click("#routes");
  await page.click('[data-camera="plan"]');
  await capture("compare");
  await page.click("#collision");
  await page.click("#hazards");
  await page.selectOption("#speed",{label:"116"});
  await page.click('[data-camera="fork"]');
  await capture("fork");
  for(const key of ["routes","collision","hazards"]) await page.uncheck("#"+key);
  await page.fill("#compare","");
  await page.selectOption("#theme","luminous-subterra");
  await page.fill("#edges","10");
  await page.click("#generate");
  await ready(1);
  await page.click('[data-camera="entry"]');
  await capture("cave");
  const row=JSON.parse(await page.locator("#data").textContent())[0];
  assert.equal(row.params.targetEdges,10);
  assert.equal(row.descriptor.method,"lsystem");
  for(const [selector,name] of [[".glb","mesh.glb"],[".zip","world.zip"]]) {
    const pending=page.waitForEvent("download");
    await page.click(selector);
    const download=await pending;
    const path=join(out,name);
    await download.saveAs(path);
    const bytes=await readFile(path);
    const hash=createHash("sha256").update(bytes).digest("hex");
    report[name]=hash;
    if(name==="mesh.glb") assert.equal(row.assets.mesh,hash);
    else {
      const folder=join(out,"unpacked");
      await mkdir(join(folder,"assets"),{recursive:true});
      let i=0;
      while(bytes.readUInt32LE(i)===0x04034b50) {
        const start=i+30+bytes.readUInt16LE(i+26), end=start+bytes.readUInt32LE(i+18);
        const file=bytes.toString("utf8",i+30,start);
        assert.match(file,/^(manifest\.json|assets\/[a-f0-9]{64}\.(glb|json))$/);
        await writeFile(join(folder,file),bytes.subarray(start,end),{flag:"wx"});
        i=end;
      }
      await verifyHybridPackage(folder);
      const measured=await measureLabPackage(folder);
      assert(measured.ok && measured.manifestSha256===row.measured.manifestSha256);
      report.manifest=measured.manifestSha256;
    }
  }
  await page.fill("#seed","-1");
  assert.equal(await page.locator("#form").evaluate(f=>f.checkValidity()),false);
  assert.equal((await page.request.get(url+"/world?seed=99999999999&theme=silk-expanse&method=grammar")).status(),400);
  await page.locator('#atlas button[data-theme="celestial-archipelago"]').first().click();
  await ready(1);
  const selected=JSON.parse(await page.locator("#data").textContent())[0];
  assert.equal(selected.descriptor.method,"ridge");
  assert.equal(selected.seed,16838);
  assert.equal(await page.locator("#edges").inputValue(),"");
  assert.equal(await page.locator("article h2").textContent(),"Celestial Archipelago · 天穹群岛");
  assert.equal(selected.motion.qualified,false);
  assert(selected.game.some(f=>f.kind==="island" && f.player));
  assert(selected.game.some(f=>f.kind==="return" && f.player));
  assert.equal(row.motion,null);
  assert.notEqual(selected.measured.manifestSha256,row.measured.manifestSha256);
  report.archive=selected.measured.manifestSha256;
  await page.click('[data-camera="orbit"]');
  await page.setViewportSize({width:390,height:844});
  await capture("phone");
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1440,height:900});
  await page.locator('#atlas button[data-theme="luminous-subterra"]').first().click();
  await ready(1);
  await page.click('[data-camera="plan"]');
  await page.check("#hazards");
  const cave=JSON.parse(await page.locator("#data").textContent())[0];
  assert.equal(cave.motion.stops.length,3);
  assert.equal(cave.motion.blocked.length,2);
  assert(cave.game.some(t=>t.wingImpacts===2));
  await capture("hazards");
  await page.selectOption("#filter","screened");
  assert.equal(await page.locator("#atlas button").count(),0);
  await page.selectOption("#theme","celestial-archipelago");
  assert.equal(await page.locator("#atlas button").count(),22);
  await page.locator("#atlas button").first().click();
  await ready(1);
  const screened=JSON.parse(await page.locator("#data").textContent())[0];
  assert.equal(screened.seed,507816);
  assert.equal(screened.motion.reached,screened.motion.transfers);
  assert.equal(screened.motion.released,8);
  assert.equal(screened.motion.recovered,true);
  assert.equal(screened.motion.qualified,false);
  await page.locator("#atlas button").nth(1).click();
  await ready(2);
  assert.deepEqual(JSON.parse(await page.locator("#data").textContent()).map(r=>r.seed),[72271,507816]);
  await capture("screened");
  assert.equal((await page.request.get(url+"/world?theme=silk-expanse&method=search&seed=123&edges=21")).status(),400);
  assert.deepEqual(report.errors,[]);
} finally {
  await writeFile(join(out,"viewer.json"),JSON.stringify(report,null,2));
  await browser.close();
  server.close();
}
console.log(report);
