// Experimental host scheduling test, not a production dependency.
// The two real blocking samples in evidence/consolidation/game approach
// a corner within one forecast interval. Test both possible crossing orders.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const dir=path.resolve(process.argv[2]);
assert(!fs.existsSync(path.join(dir,'.git')));
const src=path.join(dir,'SOURCE_REVISION.json');
const before=fs.readFileSync(src),revision=JSON.parse(before);
assert.equal(revision.sourceCommit,'84c9f6e8201387e9d1481d5391152d2a30a4057f');
const config=path.join(dir,'v2w-corner-test.config.mjs');
const anchor='    collisionRing(centerX, centerZ, 0);';
const extra=`
    // The 5 x 5 neighborhoods of an axial and a diagonal step both
    // fit the existing 41-slot ceiling. Their union uses 36 slots.
    if (inFlight && this.collisionRadius === 2 && this.maxLoadedChunks >= 36) {
      const dx = Math.sign(velocity.x), dz = Math.sign(velocity.z);
      const dt = .55;
      const crossedX = Math.floor((position.x+velocity.x*dt)/CHUNK_SIZE) !== centerX;
      const crossedZ = Math.floor((position.z+velocity.z*dt)/CHUNK_SIZE) !== centerZ;
      if (crossedX) collisionRing(centerX+dx, centerZ, .6);
      if (crossedZ) collisionRing(centerX, centerZ+dz, .6);
      if (crossedX && crossedZ) collisionRing(centerX+dx, centerZ+dz, 1.2);
    }`;
const plugin=`import base from './vite.config.ts';
export default env=>{
  if(env.mode!=='morphogenesis')throw Error('Trial only');
  const cfg=base(env);
  cfg.resolve.alias['#v2w-stream']=${JSON.stringify(path.resolve('stream/index.js'))};
  cfg.plugins.unshift({name:'v2w-corner-test',enforce:'pre',transform(src,id){
    if(!id.endsWith('/world/worldStreamer.ts'))return;
    const anchor=${JSON.stringify(anchor)};
    if(src.split(anchor).length!==2)throw Error('Host coverage contract changed');
    return src.replace(anchor,anchor+${JSON.stringify(extra)});
  }});
  return cfg;
}`;
fs.writeFileSync(config,plugin,{flag:'wx'});
try{
  fs.writeFileSync(src,JSON.stringify({...revision,dirty:true}));
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--mode','morphogenesis',
    '--config','v2w-corner-test.config.mjs','--outDir','dist-corner'],{cwd:dir,stdio:'inherit'});
}finally{fs.writeFileSync(src,before);fs.unlinkSync(config)}
