// A host demonstrates the two public SDK entry points against the exact GLB.
import {BufferGeometry,BufferAttribute,Matrix4} from 'three';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {flightRegion} from 'v2wpro';

const [game,input,glb,out]=process.argv.slice(2);
const sdk=pathToFileURL(resolve(game,'vendor/jielliuq-rigid/runtime/dist/')+'/');
const {createRuntime,VERSION,SOURCE}=await import(new URL('index.js',sdk));
const {createStaticWorld}=await import(new URL('three.js',sdk));
const hash=x=>createHash('sha256').update(x).digest('hex');
assert.equal(VERSION,'0.7.0');
assert.equal(hash(readFileSync(resolve(game,'vendor/jielliuq-0.7.0.tgz'))),'3a2c73156c78f20c372795fde536d48f267b0d2240b56b9d50b4dc5c72e2303d');
const project=JSON.parse(readFileSync(input));
const {bytes,colliders,spawn}=flightRegion(project);
assert.deepEqual(Buffer.from(bytes),readFileSync(glb));
const objects=colliders.map(({id,positions,translation})=>({
  id,geometry:new BufferGeometry().setAttribute('position',new BufferAttribute(positions,3)),
  matrix:new Matrix4().makeTranslation(...translation)
}));
const world=await createStaticWorld(objects);
for(const o of objects)o.geometry.dispose();
const initial={episodeId:hash(bytes),seed:project.seed,spawn};
const client=createRuntime({initial,world});
for(let i=0;i<4;i++){
  const command={schemaVersion:'0.1',episodeId:initial.episodeId,worldEpoch:world.epoch,commandId:'flight-'+i,
    expectedTick:i*120,ticks:120,input:{pitch:0,yaw:0,roll:0,boost:false,surface:'none'}};
  const r=client.step(command);
  assert(r.ok,JSON.stringify(r));
  if(r.blocked){assert.equal(r.blocked,'COLLISION');break}
}
const replay=client.exportReplay(),result=client.observe();
const other=createRuntime({initial,world});
assert(other.runReplay(replay).ok);
assert.deepEqual(other.observe(),result);
writeFileSync(out,JSON.stringify({VERSION,SOURCE,sha256:hash(bytes),result,replay},null,2));
console.log(result.tick,result.flight.position,result.obstruction);
