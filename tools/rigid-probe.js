// Opt-in isolated package consumer. No motion code is bundled in V2Wpro.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {consumeRegion,movingRegion} from '../src/moving-region.js';
const [dir,out]=process.argv.slice(2);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const archive=hash(fs.readFileSync(path.join(dir,'jielliuq-0.7.0-alpha.1.tgz')));
assert.equal(archive,'c229ecfb4cba23b40ee5d0f6e0c5a88aa8cdf0ce0751d80e4f9e1133bab1c3d4');
const load=file=>import(pathToFileURL(path.resolve(dir,'node_modules',file)));
const {BufferGeometry,BufferAttribute}=await load('three/build/three.module.js');
const {VERSION,SOURCE,createRigidWorld,createRigidRuntime}=await load('jielliuq/dist/index.js');
assert.equal(VERSION,'0.7.0-alpha.1');
assert.equal(SOURCE,'add6cd3ca5403ae39fe1b3f2c6d8f6ad2ca9a888462cf9788cd5b5fb2461bfa2');
const encoded=JSON.stringify(movingRegion().region);
const tile=consumeRegion(JSON.parse(encoded));
const {theme,seed,surface:{id,revision,origin,linear},spawn}=tile.region;
assert.equal(consumeRegion(tile.region,120).offset.x,8);
assert.throws(()=>consumeRegion(tile.region,240));
const geometry=new BufferGeometry().setAttribute('position',new BufferAttribute(tile.positions,3));
const body={id,revision,geometry,origin,linear};
const world=await createRigidWorld([body]);

const runtime=createRigidRuntime(world,spawn);
const samples=[];
for(let tick=0;tick<192;tick++){
  const command=tick===0?{tick,capture:id}:tick===144?{tick,release:true}:{tick};
  const preview=runtime.preview(command);
  const receipt=runtime.step(command);
  assert.deepEqual(receipt,preview);
  assert.ok(receipt.ok,JSON.stringify(receipt));
  if(tick===0)assert.equal(receipt.state.phase,'CAPTURING');
  if(tick===143)assert.equal(receipt.state.phase,'GLIDING');
  if(tick===144)assert.ok(receipt.events.includes('RELEASED'));
  if(tick%24===0||tick===143||tick===191)samples.push(receipt);
}
const replay=JSON.parse(JSON.stringify(runtime.exportReplay()));
const restored=createRigidRuntime(world,spawn).restore(replay);
assert.deepEqual(restored,runtime.observe());
assert.equal(restored.tick,192);
fs.writeFileSync(out,JSON.stringify({scope:'one finite translating tile, isolated consumer',VERSION,SOURCE,
  archive,theme,seed,id,triangles:tile.positions.length/9,sha256:hash(tile.positions),linear:body.linear,
  region:tile.region,samples,restored,exactReplay:true},null,2)+'\n');
geometry.dispose();
console.log(VERSION,restored.tick,restored.phase,restored.position);
