import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {exportExchange,flightStudy} from '../src/exchange.js';
import {readProject,makeProject,writeLibrary,loadLibrary,libraryKey} from '../src/project.js';
import {packet,exportTiles} from '../src/landscape.js';
import {tileBounds,coordinatesPerGroup,outside} from '../src/tile-index.js';
import {Triangle,Vector3} from 'three';
import {generateTile,themes} from '../stream/index.js';
import {transect} from '../src/transect.js';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const entry=bytes=>JSON.parse(new TextDecoder().decode(
  bytes.subarray(20,20+new DataView(bytes.buffer,bytes.byteOffset).getUint32(12,true))
)).scenes[0].extras.flightEntry;

test('8131 launches from a clear corridor, original exchange bytes remain readable',()=>{
  const w=JSON.parse(readFileSync('examples/district.json'));
  const safe=exportExchange(flightStudy(w));
  assert.deepEqual(entry(safe),{version:1,position:[0,132,22],toward:[0,132,-226]});
  assert.equal(digest(safe),'c9aa6c82b120bdf08c01f39902d4904b4fd108cd54de66b09ba3718b79ba7de5');
  assert.equal(digest(exportExchange(w)),'a707d463ce3279c9517d51b3dccde296c461eea2131b214315923b58b4f383d0');
  w.topology.nodes.find(n=>n.id==='crest').position=[0,132,-225];
  assert.throws(()=>flightStudy(w),/corridor/);
});
test('0.8.0 projects retain their producing identity through import and re-export',()=>{
  const p={...makeProject(themes[0],16838),generator:'v2w-stream/1@0.8.0'};
  const tiles=[packet({theme:p.theme,seed:p.seed,generator:p.generator,x:0,z:0,far:false})];
  const loaded=readProject(JSON.parse(JSON.stringify(p)));
  assert.equal(loaded.generator,p.generator);
  assert.equal(digest(exportTiles(tiles,loaded)),digest(exportTiles(tiles,p)));
});
test('24757 has a clear transfer canopy and a byte-identical 0.8.0 replay',()=>{
  const archive=generateTile(themes[0],24757,0,0,undefined,'0.8.0');
  const current=generateTile(themes[0],24757,0,0);
  assert.equal(createHash('sha256').update(archive.positions).update(archive.colors).digest('hex'),
    '0cd51f38ed41c900655eca3f612f5fbabb48c819a37ae4c52068dfc6d1deba2c');
  assert.deepEqual(packet({theme:themes[0],seed:24757,x:0,z:0,generator:'v2w-stream/1@0.8.0'})
    .positions.subarray(0,archive.positions.length),archive.positions);
  // The first blocked sample of the expanded 120 Hz lateral matrix.
  const center=new Vector3(96.28796613419362,107.74549883788104,88.0798365461811);
  function nearest({positions:p}){
    const tri=new Triangle(),q=new Vector3();
    let d=Infinity;
    for(let i=0;i<p.length;i+=9){
      tri.a.fromArray(p,i);tri.b.fromArray(p,i+3);tri.c.fromArray(p,i+6);
      d=Math.min(d,tri.closestPointToPoint(center,q).distanceTo(center));
    }
    return d;
  }
  assert.ok(nearest(archive)<3.46);
  assert.ok(nearest(current)>4);
  assert.throws(()=>generateTile(themes[0],0,0,0,undefined,'unknown'),/replay/);
});
test('quota pressure drops only previews, both project generations survive',()=>{
  const data=new Map();
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{
    if(v.includes('jpeg'))throw new DOMException('full','QuotaExceededError');
    data.set(k,v);
  }};
  const first={id:'a',project:makeProject(themes[0],23)};
  writeLibrary(storage,[first]);
  const rows=writeLibrary(storage,[{...first,project:makeProject(themes[1],45),thumbnail:'data:image/jpeg;base64,AQ=='}]);
  assert.equal(rows[0].thumbnail,undefined);
  assert.equal(loadLibrary(storage).entries[0].project.seed,45);
  data.set(libraryKey,'bad');
  assert.deepEqual(loadLibrary(storage).entries[0].project,first.project);
});
test('near collision groups enclose every vertex, including the tail group',()=>{
  for(const theme of themes)for(const [x,z] of [[0,0],[3,-2],[-9,4]]){
    const {positions:a}=packet({theme,seed:0xffffffff,x,z,far:false});
    const {box,groups}=tileBounds(a);
    for(let i=0;i<a.length;i+=3){
      const point={x:a[i],y:a[i+1],z:a[i+2]};
      assert.ok(!outside(groups,6*Math.floor(i/coordinatesPerGroup),point,0));
      assert.ok(!outside(box,0,point,0));
    }
  }
});
test('full detail valley exports are bounded and use their own axis',()=>{
  for(const [k,seed] of [[0,16838],[1,507816]]){
    let count=0;
    const bytes=transect(makeProject(themes[k],seed),(n,total)=>{assert.equal(total,49);count=n});
    assert.equal(count,49);
    const {position,toward}=entry(bytes);
    assert.equal(position[k?0:2]-toward[k?0:2],60);
    assert.equal(position[1],toward[1]);
    assert.ok(bytes.byteLength<50000000);
  }
  assert.throws(()=>transect(makeProject(themes[2],12)),/tidal/);
});
