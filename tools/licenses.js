import {createHash} from 'node:crypto';
import { readFileSync } from "node:fs";
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
for (const [name, p] of Object.entries(lock.packages)) {
  if (!name) {
    if (p.license !== "AGPL-3.0-only AND MIT") throw Error("Review application licensing");
    continue;
  }
  // Only the AGPL web application links the pinned historical motion engine.
  // Its original package contains the licence, source, build scripts and examples.
  if(name==='node_modules/jielliuq'){
    const file='vendor/jielliuq-0.10.0.tgz';
    if(!p.dev||p.license!=='AGPL-3.0-only'||p.version!=='0.10.0'||p.resolved!=='file:'+file||
      createHash('sha256').update(readFileSync(file)).digest('hex')!=='dc804447056c5bec1afcb1a8009cbf300f9776c48abf1bb7b01907856f755694')
      throw Error('Review engine licence and provenance');
    console.log(name,p.license);
    continue;
  }
  if (
    ![
      "MIT",
      "Apache-2.0",
      "BSD-3-Clause",
      "BSD-2-Clause",
      "(MIT OR GPL-3.0-or-later)",
    ].includes(p.license)
  )
    throw Error("Review license for " + name + ": " + p.license);
  console.log(name || "V2Wpro", p.license);
}
