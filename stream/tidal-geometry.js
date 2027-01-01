import {BufferAttribute,BufferGeometry,Triangle,Vector3} from 'three';
import {tidalSpawn,tidalVersion} from './tidal.js';
import {size} from './field.js';
import {parseTidalRepair} from './repair-tile.js';

// The motion adapter is supplied by the host. This module never loads code
// named by a trace and accepts only the versioned, bounded flight corridor.
const radius=3.2;
const local=(p,o)=>({x:p.x-o.x,y:p.y-o.y,z:p.z-o.z});
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
const point=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
function validate(t,{allowRepair=false}={}){
  // Recipe identity includes the host and the sweep ABI. Accept only tested
  // producer/consumer pairs, including the two earlier research archives.
  const compatible=(t?.engine==='jielliuq/0.10.0-dev.1'&&
    ['v2w-stream/0.13.0-dev.1','v2w-stream/0.13.0-dev.2'].includes(t.generator))||
    (t?.engine==='jielliuq/0.10.0-dev.2'&&t.generator==='v2w-stream/0.13.0-dev.3')||
    (t?.engine==='jielliuq/0.10.0'&&t.generator==='v2w-stream/0.13.0');
  // Revised files must carry the complete local patch. Never consume one
  // as a historical world by ignoring its patch or inferring a default.
  const original=compatible&&t.format==='v2w-tidal-flight/1'&&!Object.hasOwn(t,'repair');
  const repair=allowRepair&&t?.format==='v2w-tidal-flight/2'&&t.generator==='v2w-stream/0.15.0'&&
    t.engine==='jielliuq/0.10.0'&&t.truncated===false&&Array.isArray(t.impacts)&&Array.isArray(t.attempts)&&
    parseTidalRepair(t.repair,t.theme,t.seed);
  if(!(original||repair&&repair.opening===t.opening)||t.world!==tidalVersion||t.hz!==120||
    (t.opening!==undefined&&![0,8,16,24].includes(t.opening))||
    t.seed!==(t.seed>>>0)||!['estuary','snowmelt'].includes(t.theme)||
    !Array.isArray(t.positions)||t.positions.length<2||t.positions.length>7201||
    !point(t.positions[0])||distance(t.positions[0],tidalSpawn(t.theme,t.seed).position)>.01)
    throw Error('Trace identity or spawn');
  const allowed=(p,i)=>point(p)&&Math.abs(p.y)<=1500&&p.x>=0&&p.x<=220&&p.z<=220&&p.z>=-2640&&
    (!i||distance(p,t.positions[i-1])<=5);
  for(const [i,p] of t.positions.entries())if(!allowed(p,i))throw Error('Outside supported corridor at '+i);
  const {impacts=[],attempts=[]}=t;
  if(!Array.isArray(impacts)||impacts.length>=t.positions.length||
    impacts.some((i,k)=>!Number.isInteger(i)||i<1||i>=t.positions.length||k>0&&i<=impacts[k-1])||
    !Array.isArray(attempts)||attempts.length>256||attempts.length>impacts.length)
    throw Error('Invalid impact record');
  const index=new Map();
  for(const [j,row] of attempts.entries()){
    if(!row||row.tick!==impacts[j]||!['shield','hull'].includes(row.envelope)||!allowed(row.target,row.tick))
      throw Error('Invalid impact attempt');
    index.set(row.tick,row);
  }
  return {impacts,index,repair:repair||null};
}
// A cell contains terrain, a deck, piers and arches. Only a unique hit on
// an arch can be addressed by the opening parameter. Resolve the original
// triangle soup at the witness point, independent of BVH triangle ordering.
function identify(tile,hit){
  if(!tile||!point(hit.point))return {feature:null,editable:false};
  const probe=new Vector3().copy(hit.point).sub(tile.origin);
  const p=new Vector3(),tri=new Triangle(),features=new Set();
  for(const {id,first,end} of tile.spans){
    for(let i=3*first;i<3*end;i+=9){
      tri.a.fromArray(tile.positions,i);
      tri.b.fromArray(tile.positions,i+3);
      tri.c.fromArray(tile.positions,i+6);
      tri.closestPointToPoint(probe,p);
      if(p.distanceToSquared(probe)<=1e-12){features.add(id);break}
    }
  }
  const feature=features.size===1?[...features][0]:null;
  return {feature,editable:!!feature&&tile.origin.x===0&&feature.includes('.tidal.')};
}

function add(adapter,id,positions,x=0,z=0){
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(positions,3));
  geometry.computeBoundingBox();
  const origin={x:x*size,y:0,z:z*size};
  adapter.addChunk({id,origin,chunkX:x,chunkZ:z,geometry,bounds:geometry.boundingBox});
  return geometry;
}

export {radius,local,validate,identify,add};
