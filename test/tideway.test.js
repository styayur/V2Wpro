import test from 'node:test';
import assert from 'node:assert/strict';
import {generateTile, generateOutlook, tideway, size} from '../stream/index.js';

test('the lower cuts cross signed boundaries and pass through watertight ribs', () => {
  const heights = new Set();
  for (const theme of ['silk-expanse','celestial-archipelago']) {
    const silk = theme === 'silk-expanse';
    for (const seed of [0,1,4294967295,334458,...Array.from({length:24},(_,i)=>Math.imul(i,0x9e3779b1)>>>0)]) {
      const {axis,height,level} = tideway(theme,seed);
      heights.add(height(0,0));
      const [x,z] = silk ? [-3,0] : [0,-3];
      const arch = tile => {
        const span=tile.spans.find(s=>s.id.includes('.tide.'));
        return tile.positions.slice(span.first*3,span.end*3);
      };
      const near = generateTile(theme,seed,x,z), p = arch(near);
      assert.deepEqual(p,arch(generateOutlook(theme,seed,x,z)));
      const edges = new Map();
      for(let i=0;i<p.length;i+=9) {
        const vertices=[0,3,6].map(d=>p.slice(i+d,i+d+3).join(','));
        for(let j=0;j<3;j++){
          const k=[vertices[j],vertices[(j+1)%3]].sort().join('/');
          edges.set(k,(edges.get(k)??0)+1);
        }
      }
      assert.deepEqual([...new Set(edges.values())],[2]);
      const throat=near.hints.find(h=>h.position.y<level+95).position;
      assert.ok(Math.abs((silk?throat.z:throat.x)-axis(0,-550))<.001);
      assert.ok(throat.y-height(throat.x,throat.z)>24);
      for (let j=-45;j<45;j++) {
        const z=j*size, u=axis(0,z);
        const bed = v=>silk ? height(v,u) : height(u,v);
        assert.ok(Math.abs(bed(z+.001)-bed(z-.001))<.005);
        assert.ok(Math.abs(bed(z)-level)<54);
      }
    }
  }
  assert.ok(heights.size>48);
  assert.throws(()=>tideway('luminous-subterra',1));
  assert.throws(()=>tideway('silk-expanse',-1));
});
