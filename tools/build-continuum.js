import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { makeContinuumWorld } from "../src/continuum-world.js";
import { exportExchange } from "../src/exchange.js";

const [seedText,capabilityFile,prefix]=process.argv.slice(2);
if (!prefix || !capabilityFile) throw Error("Usage: node tools/build-continuum.js uint32 capabilities.json output-prefix");
const capabilities=JSON.parse(readFileSync(capabilityFile,"utf8"));
const world=makeContinuumWorld(Number(seedText),capabilities);
const json=JSON.stringify(world,null,2)+"\n";
const glb=exportExchange(world);
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
writeFileSync(prefix+".json",json,{flag:"wx"});
writeFileSync(prefix+".glb",glb,{flag:"wx"});
writeFileSync(prefix+".manifest.json",JSON.stringify({
  schema:"continuum-delivery/1",world:"continuum",version:"1.0.0",seed:world.seed,
  ruleRevision:world.extensions.continuumRecipe.ruleRevision,geometry:"finite-static",license:"MIT",
  source:"src/continuum-world.js",capabilities,
  assets:{worldir:{sha256:hash(json),bytes:Buffer.byteLength(json)},glb:{sha256:hash(glb),bytes:glb.length}},
  qualification:"unverified-development",humanAcceptance:"not_executed",
},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({seed:world.seed,glbSha256:hash(glb),bytes:glb.length}));
