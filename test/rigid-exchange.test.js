import test from 'node:test';
import assert from 'node:assert/strict';
import {migrationDeck} from '../src/rigid-exchange.js';
test('reproduce migration deck from WorldIR, retaining separate collision triangles',()=>{
  const a=migrationDeck();
  assert.deepEqual(a,migrationDeck());
  assert.notDeepEqual(a,migrationDeck(391));
  assert.throws(()=>migrationDeck(-1));
  assert.equal(a.qualification,undefined);
  assert.equal(a.bodies.length,6);
  assert.notDeepEqual(a.resources['study-deck/display'],a.resources['study-deck/hull']);
  for(const body of a.bodies){
    const mesh=a.resources[body.collision];
    const render=a.resources[body.render];
    const triangles=m=>m.indices.flatMap(i=>m.positions.slice(i*3,i*3+3));
    assert.deepEqual(triangles(render),triangles(mesh),body.id);
    assert.ok(mesh.indices.every(i=>i>=0&&3*i<mesh.positions.length));
    for(const tick of [0,3600,7200])for(let j=0;j<mesh.positions.length;j++){
      const k=j%3;
      const x=mesh.positions[j]+body.origin[k]+body.linear[k]*tick/120;
      assert.ok(x>=body.bounds[0][k]&&x<=body.bounds[1][k]);
    }
  }
});
