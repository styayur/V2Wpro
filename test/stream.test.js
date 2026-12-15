import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateTile, size, themes, streamSpawn } from '../stream/index.js';

const digest = t => createHash('sha256').update(t.positions).update(t.colors)
  .update(JSON.stringify([t.spans,t.hints,t.layout,t.fingerprint])).digest('hex');
function border(tile,axis,value) {
  const points=new Set();
  const p=tile.positions;
  for(let i=0;i<p.length;i+=3) {
    if(p[i+axis]===value) points.add(p[i+2-axis]+','+p[i+1]);
  }
  return [...points].sort();
}

for(const theme of themes) {
  test(theme+' has byte-stable revisits across signed and distant coordinates',()=>{
    const keys=[[0,0],[-1,0],[0,-1],[9,-8],[4366,812],[2**32+1,-29],[-(2**32),17]];
    const make=([x,z])=>digest(generateTile(theme,16838,x,z));
    const first=keys.map(make);
    assert.equal(new Set(first).size,keys.length);
    assert.deepEqual([...keys].reverse().map(make).reverse(),first);
    assert.notEqual(digest(generateTile(theme,16838,1,-29)),first[5]);
    assert.notEqual(digest(generateTile(theme,80190,0,0)),first[0]);
    assert.deepEqual(streamSpawn(theme,507816),streamSpawn(theme,507816));
  });
  test(theme+' matches both edges and keeps every triangle within its owner',()=>{
    for(const seed of [16838,80190,507816,721629,991729,4294967295]) {
      for(const [x,z] of [[0,0],[-1,0],[1,0],[0,1],[-16,-74],[4,4],[105335,-909143],[960000003,89700208]]) {
        const tile=generateTile(theme,seed,x,z);
        const p=tile.positions;
        assert.equal(p.length,tile.colors.length);
        assert.ok(p.length>0 && p.length<9*16000);
        assert.ok(p.every(Number.isFinite) && tile.colors.every(Number.isFinite));
        for(let i=0;i<p.length;i+=3)
          assert.ok(p[i]>=0 && p[i]<=size && p[i+2]>=0 && p[i+2]<=size, [theme,seed,x,z,p[i],p[i+2]].join(' '));
        for(const {first,end} of tile.spans) assert.ok(first>=0 && end>first && end<=p.length/3);
        for(const axis of [0,2]) {
          const neighbour=generateTile(theme,seed,x+Number(axis===0),z+Number(axis===2));
          assert.deepEqual(border(tile,axis,size),border(neighbour,axis,0),[theme,seed,x,z,axis].join(' '));
        }
      }
    }
  });
}
test('reject ambiguous seeds, themes and precision loss',()=>{
  assert.throws(()=>generateTile('unknown',0,0,0));
  for(const value of [Infinity,NaN,-2,.5,2**32]) assert.throws(()=>generateTile(themes[0],value,0,0));
  for(const value of [Infinity,NaN,.2,2**40]) assert.throws(()=>generateTile(themes[2],1,0,value));
});
