import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { comparison, holdout, cases } from "../lab/experiment.js";
import { recipeDigest } from "../lab/export/package.js";

const load=async name=>JSON.parse(await readFile(new URL("../lab/experiments/"+name+".json",import.meta.url),"utf8"));
const [study,feedback,motion,atlas]=await Promise.all(["study","feedback","motion","atlas"].map(load));
const complete=r=>r.released===feedback.attempts && r.recovered && r.transfers>0 &&
  r.reached===r.transfers && !r.stops.length;

test("frozen motion results cover exactly the fixed samples, including cross-method overlaps",async()=>{
  assert.equal((await recipeDigest()).digest,study.generator);
  assert.equal(study.generator,feedback.generator);
  assert.equal(motion.generator,study.generator);
  assert.equal(motion.kernel,feedback.kernel);
  assert.equal(feedback.qualified,false);
  assert.equal(feedback.human,null);
  assert.equal(motion.records.length,cases.length*2);
  for(const phase of ["expand","holdout"]) {
    const rows=Object.values(feedback.selected).filter(r=>r.phase===phase);
    assert.equal(rows.length,motion.identities[phase].distinct);
    for(const [theme,method] of cases) {
      const indices=r=>r.phase===phase && r.theme===theme && r.method===method;
      const m=motion.records.find(indices), experiment=study.records.find(indices);
      const samples=rows.filter(r=>r.theme===theme && r.methods.includes(method));
      assert.deepEqual(samples.map(r=>r.seed).sort((a,b)=>a-b),phase==="expand"?comparison(100):holdout);
      assert.equal(samples.filter(complete).length,m.complete);
      assert.equal(samples.filter(r=>complete(r) && !experiment.screenFailures.includes(r.seed)).length,m.eligibleAndComplete);
      assert.equal(samples.reduce((n,r)=>n+r.transfers+feedback.attempts+1,0),m.probeCount);
      assert.equal(m.elites,experiment.archiveCells);
      if(phase==="holdout") assert.equal(m.cells,undefined);
      else {
        assert.equal(new Set(m.cells.map(c=>c.cell)).size,m.cells.length);
        for(const c of m.cells) {
          const s=feedback.selected[c.manifest];
          assert(complete(s) && s.phase===phase && s.theme===theme && s.methods.includes(method) && s.seed===c.seed);
          assert(!experiment.screenFailures.includes(c.seed));
        }
      }
    }
  }
});
test("browser and representative archive identities resolve without hiding failed trials",()=>{
  for(const e of atlas) {
    const s=feedback.selected[e.manifest];
    assert(s && s.seed===e.seed && s.theme===e.theme && s.methods.includes(e.method));
    assert(!study.records.find(r=>r.phase==="expand" && r.theme===e.theme && r.method===e.method).screenFailures.includes(e.seed));
  }
  for(const id of Object.keys(feedback.game)) assert(feedback.selected[id]);
  const flights=Object.values(feedback.game).flat();
  assert(flights.some(f=>!f.player && f.shield));
  assert(flights.some(f=>f.player && f.wingImpacts));
  assert(flights.some(f=>f.kind==="return" && f.player));
});
