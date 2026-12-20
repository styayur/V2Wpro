// Run against the installed downstream tree. Read only the published SDK and
// verify the archive and the exact exchange bytes before replaying the deck.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {migrationDeck} from '../src/rigid-exchange.js';
const [dir,out]=process.argv.slice(2);
const hash=b=>createHash('sha256').update(b).digest('hex');
const archive=hash(fs.readFileSync(path.join(dir,'vendor/jielliuq-0.7.0.tgz')));
assert.equal(archive,'3a2c73156c78f20c372795fde536d48f267b0d2240b56b9d50b4dc5c72e2303d');
const {VERSION,SOURCE,readRigidExchange,createRigidRuntime}=await import(pathToFileURL(path.resolve(dir,'vendor/jielliuq-rigid/runtime/dist/index.js')));
assert.equal(VERSION,'0.7.0');
const bytes=fs.readFileSync(path.join(dir,'src/world/migration.json'));
assert.deepEqual(JSON.parse(bytes),migrationDeck());
const {world,identity}=await readRigidExchange(bytes);
assert.equal(identity.digest,hash(bytes));
const pose=world.pose('runout-deck',1),original=world.pose('runout-deck',0);
assert.notDeepEqual(pose.quaternion,original.quaternion);
assert.equal(world.pose('study-deck',1).origin.x,.65);
const spawn={position:{x:0,y:6,z:-70},velocity:{x:0,y:0,z:68}};
const runtime=createRigidRuntime(world,spawn),trace=[];
for(let tick=0;tick<192;tick++){
  const command=tick===0?{tick,capture:'approach-deck'}:tick===95?{tick,release:true}:{tick};
  const forecast=runtime.preview(command);
  const step=runtime.step(command);
  assert.deepEqual(step,forecast);assert(step.ok,JSON.stringify(step));
  if(tick%24===0||tick===94||tick===95||tick===191)trace.push(step);
}
const replay=structuredClone(runtime.exportReplay());
assert.deepEqual(createRigidRuntime(world,spawn).restore(replay),runtime.observe());
assert(trace.some(p=>p.state.phase==='GLIDING'));
assert(trace.some(p=>p.events.includes('RELEASED')));
const contacts=world.nearby({x:.65,y:6,z:90},1,20);
assert(contacts.some(p=>p.id==='study-deck'&&Math.abs(p.velocity.x-.65)<1e-6));
const collision=world.sweep({x:0,y:6,z:67},{x:0,y:6,z:67},3.2,1.99,2);
assert.equal(collision?.id,'ferry');
fs.writeFileSync(out,JSON.stringify({VERSION,SOURCE,archive,identity,pose,contacts,collision,trace,replay:true},null,2)+'\n');
console.log('192 steps, fixed-axis motion, contact velocity, moving obstacle and restore',VERSION);
