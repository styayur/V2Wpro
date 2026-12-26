// Isolated companion. Keep the host build and published SDK immutable.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {migrationDeck} from '../src/rigid-exchange.js';
import {verifySemantic} from '../src/semantic-study.js';

const [root,out]=process.argv.slice(2);
const sha=b=>createHash('sha256').update(b).digest('hex');
const archive=sha(readFileSync(resolve(root,'vendor/jielliuq-0.7.0.tgz')));
assert.equal(archive,'3a2c73156c78f20c372795fde536d48f267b0d2240b56b9d50b4dc5c72e2303d');
const {VERSION,readRigidExchange}=await import(pathToFileURL(resolve(root,'vendor/jielliuq-rigid/runtime/dist/index.js')));
assert.equal(VERSION,'0.7.0');
const bytes=readFileSync('examples/fusion/citadel/project.json');
const project=JSON.parse(bytes);
const {navigation,failures}=verifySemantic(project);
assert.deepEqual(failures,[]);
const edge=navigation.edges.find(e=>e.mode==='flyover'&&e.clear);
const [a,b]=[edge.from,edge.to].map(id=>navigation.nodes.find(n=>n.id===id).position);
const p={x:(a[0]+b[0])/2,y:edge.y,z:(a[2]+b[2])/2};
const exchange=migrationDeck(project.seed);
exchange.worldId='citadel-crossing';
const obstacle=exchange.bodies.find(b=>b.id==='ferry');
const delta=[p.x,p.y,p.z].map((v,k)=>v-obstacle.origin[k]-obstacle.linear[k]*2);
const translate=v=>v.map((x,k)=>x+delta[k]);
obstacle.origin=translate(obstacle.origin);
obstacle.bounds=obstacle.bounds.map(translate);
const data=new TextEncoder().encode(JSON.stringify(exchange));
const {identity,world}=await readRigidExchange(data);
assert.equal(sha(data),identity.digest);
const trials=[.5,2,3.5].map(t=>{
  const hit=world.sweep(p,p,navigation.radius,t-.01,t);
  return {t,position:world.pose(obstacle.id,t).origin,hit:hit?.id??null};
});
assert.deepEqual(trials.map(t=>t.hit),[null,'ferry',null]);
const report={scope:'stationary mid-edge probe, separate moving obstacle only',VERSION,archive,identity,
  project:sha(bytes),edge,probe:p,radius:navigation.radius,obstacle,trials};
writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(trials);
