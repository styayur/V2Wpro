import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateTile, generateOutlook, size, themes, streamSpawn } from '../stream/index.js';
import { field, spine } from '../stream/field.js';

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

test('a shaft has two opposed landings and a clear central climb',()=>{
  for(const seed of [16838,507816,80190]) {
    const tile=generateTile(themes[2],seed,0,0);
    assert.equal(tile.layout,'amber-well');
    const shelf=tile.spans.find(s=>s.id.includes('.gallery.'));
    let left=false,right=false;
    for(let j=shelf.first;j<shelf.end;j++) {
      const x=tile.positions[j*3];
      left ||= x<110;
      right ||= x>110;
      assert.ok(Math.abs(x-110)>=55);
    }
    assert.ok(left && right);
    for(let i=0;i<tile.positions.length;i+=9) {
      const a=[0,3,6].map(k=>tile.positions[i+k]);
      const b=[2,5,8].map(k=>tile.positions[i+k]);
      const h=[1,4,7].map(k=>tile.positions[i+k]);
      if(Math.max(...h)<130 || Math.min(...h)>410) continue;
      assert.ok(Math.min(...a)>130 || Math.max(...a)<90 || Math.min(...b)>130 || Math.max(...b)<90);
    }
  }
});

test('twisted returns keep a solid section through both vertical banks',()=>{
  const tile=generateTile(themes[1],507816,0,0);
  const coil=tile.spans.find(s=>s.id.includes('.coil.'));
  const point=i=>Array.from(tile.positions.slice(3*i,3*i+3));
  const widths=[];
  const capVertices=(17-2)*3;
  for(let i=coil.first+capVertices;i<coil.end-capVertices;i+=17*6){
    const left=point(i),right=point(i+13*6);
    assert.ok(Math.hypot(...right.map((v,k)=>v-left[k]))>=19);
    widths.push(right[1]-left[1]);
  }
  assert.ok(Math.min(...widths)<-19 && Math.max(...widths)>19);
});

test('a descending warp stays above both edges of its crossing apron',()=>{
  const seed=507816,z=-10;
  for(const x of [1,3]){
    const tile=generateTile('silk-expanse',seed,x,z);
    const f=field(seed),centre=spine(f,x,z,.5,true)[0];
    const arm=tile.spans.find(s=>s.id.endsWith('.weft.-10'));
    let low=false,high=false;
    for(let i=arm.first*3;i<arm.end*3;i+=3){
      const [across,y,along]=tile.positions.subarray(i,i+3);
      if(Math.abs(across-centre)>10)continue;
      low ||= along<94;
      high ||= along>126;
      assert.ok(spine(f,x,z,along/size,true)[1]-y>3.2);
    }
    assert.ok(low && high);
  }
});

test('a pair of open sinkholes joins the valley to continuous daylight',()=>{
  for(const seed of [334458,0,16838,4294967295]){
    for(const row of [0,-2]){
      const tile=generateTile(themes[2],seed,0,row);
      assert.equal(tile.layout,'amber-well');
      let shoulder=0;
      const p=tile.positions;
      for(let j=0;j<p.length;j+=9){
        const x=[0,3,6].map(k=>p[j+k]),z=[2,5,8].map(k=>p[j+k]);
        if(Math.max(p[j+1],p[j+4],p[j+7])<148)continue;
        if(Math.min(...x)<25 && Math.max(p[j+1],p[j+4],p[j+7])>312)shoulder++;
        assert.ok(Math.min(...x)>130||Math.max(...x)<90||Math.min(...z)>140||Math.max(...z)<80);
      }
      assert.ok(shoulder>0);
    }
  }
});

for(const theme of themes)test(theme+' keeps the full near/far boundary',()=>{
  for(const [x,z] of [[0,0],[-1,2],[17,-25],[0,-2]]){
    const near=generateTile(theme,334458,x,z),far=generateOutlook(theme,334458,x,z);
    assert.ok(far.positions.length<near.positions.length);
    assert.equal(far.positions.length,far.colors.length);
    assert.ok(far.positions.every(Number.isFinite));
    for(const axis of [0,2]) for(const d of [0,size])
      assert.deepEqual(border(far,axis,d),border(near,axis,d));
  }
});

test('satellite sinkholes wander across the watershed while the two main wells stay open',()=>{
  const centres=new Set();
  for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++){
    const tile=generateTile(themes[2],334458,x,z);
    const hint=tile.hints.find(h=>h.position.y>290);
    if(x===0 && (z===0 || z===-2)){
      assert.ok(hint);
      assert.equal(hint.position.x,110);
      assert.equal(hint.position.z,110+z*size);
    }else if(hint){
      const u=hint.position.x-x*size,v=hint.position.z-z*size;
      assert.ok(u>80 && v>80 && u<140 && v<140);
      centres.add([Math.round(u),Math.round(v)].join(','));
    }
  }
  assert.ok(centres.size>8);
});

test('both transfer owners keep the lateral departure band clear of cavern ribs', async () => {
  const { Triangle, Vector3 } = await import('three');
  const triangle = new Triangle(), nearest = new Vector3();
  for (const [seed,x,y,z] of [
    [16838,220.44,111.76,32.52], [927523,26,112,37], [1022551,221,102,32],
    [1093822,26,101,35], [1236364,220,118,33]
  ]) {
    for (const owner of [0,1]) {
      const point = new Vector3(x-owner*size,y,z);
      const {positions} = generateTile(themes[2],seed,owner,0);
      for (let i=0;i<positions.length;i+=9) {
        triangle.a.fromArray(positions,i);
        triangle.b.fromArray(positions,i+3);
        triangle.c.fromArray(positions,i+6);
        triangle.closestPointToPoint(point,nearest);
        assert.ok(point.distanceTo(nearest)>3.2, 'blocked seed '+seed+' owner '+owner);
      }
    }
  }
});
