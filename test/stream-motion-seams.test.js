import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateTile, size, themes } from '../stream/index.js';

// Equal positions alone can hide a change in the logical support used by a
// flight plan. Check the contact-bearing triangles independently of the skin.
function seam(tile, edge) {
  const supports = new Set();
  let end = 0;
  for (const span of tile.spans) {
    assert.ok(span.first >= end && span.first < span.end);
    assert.equal(span.first%3,0);
    assert.equal(span.end%3,0);
    assert.ok(span.end*3 <= tile.positions.length);
    end = span.end;
    for (let i=3*span.first; i<3*span.end; i+=3) {
      const p = tile.positions;
      if (p[i+2] === edge) supports.add(JSON.stringify([span.id,p[i],p[i+1]]));
    }
  }
  assert.ok(supports.size > 0);
  return [...supports].sort();
}

for (const theme of themes) {
  test(theme+' retains contact identity across a signed Z seam',()=>{
    for (const seed of [0,16838,80190,507816,4294967295]) {
      for (const [x,z] of [[0,0],[-1,-1],[105335,-909143]]) {
        const north = generateTile(theme,seed,x,z-1);
        const south = generateTile(theme,seed,x,z);
        assert.deepEqual(seam(north,size),seam(south,0),[theme,seed,x,z].join(' '));
      }
    }
  });
}
