import {BufferAttribute,BufferGeometry,Triangle,Vector3} from 'three';
import {tidalTile,tidalFleet,tidalSpawn,tidalVersion,tidalKey} from './tidal.js';
import {size} from './index.js';

// The motion adapter is supplied by the host. This module never loads code
// named by a trace and accepts only the versioned, bounded flight corridor.
const radius=3.2;
const local=(p,o)=>({x:p.x-o.x,y:p.y-o.y,z:p.z-o.z});
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
const point=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
function validate(t){
  // Recipe identity includes the host and the sweep ABI. Accept only tested
  // producer/consumer pairs, including the two earlier research archives.
  const compatible=(t?.engine==='jielliuq/0.10.0-dev.1'&&
    ['v2w-stream/0.13.0-dev.1','v2w-stream/0.13.0-dev.2'].includes(t.generator))||
    (t?.engine==='jielliuq/0.10.0-dev.2'&&t.generator==='v2w-stream/0.13.0-dev.3')||
    (t?.engine==='jielliuq/0.10.0'&&t.generator==='v2w-stream/0.13.0');
  if(!compatible||t?.format!=='v2w-tidal-flight/1'||t.world!==tidalVersion||t.hz!==120||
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
  return {impacts,index};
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

export function studyTidalFlight(trace,Adapter,{revise=false}={}){
  const {impacts,index}=validate(trace);
  const impactAudit={reported:impacts.length,reproduced:0,unresolved:[]};
  const {theme,seed,positions,opening:original=0}=trace;
  const fixed=new Adapter(),moving=[],resources=[],trials=[];
  const tiles=new Map();
  const first=Math.floor(Math.min(...positions.map(p=>p.z))/size)-1;
  const last=Math.floor(Math.max(...positions.map(p=>p.z))/size)+1;
  // Retain the neighbouring cells and regenerate only the editable column.
  function column(x,opening){
    for(let z=first;z<=last;z++){
      const tile=tidalTile(theme,seed,x,z,false,opening);
      const key=x+','+z;
      tiles.set(key,{positions:tile.positions,spans:tile.spans,origin:{x:x*size,y:0,z:z*size}});
      resources.push(add(fixed,key,tile.positions,x,z));
    }
  }
  function sweep(i,b,r){
    const a=positions[i-1];
    let hit=fixed.sweepSphere(a,b,r);
    // Poses are translations, linearly interpolated within each tick.
    for(const {adapter,pose} of moving){
      const candidate=adapter.sweepSphere(local(a,pose(i-1)),local(b,pose(i)),r);
      if(candidate&&(!hit||candidate.fraction<hit.fraction))hit=candidate;
    }
    return hit;
  }
  function test(opening){
    column(0,opening);
    // Shield recovery replaces the endpoint. Audit the proposed chord on the
    // original geometry before replaying it against any proposed revision.
    const proposed=new Map();
    for(const tick of impacts){
      const row=index.get(tick);
      const hit=row&&sweep(tick,row.target,row.envelope==='shield'?radius+.06:radius);
      if(hit)proposed.set(tick,hit);
      if(opening===original){
        if(hit)impactAudit.reproduced++;
        else impactAudit.unresolved.push(tick);
      }
    }
    if(impactAudit.unresolved.length)return {opening,status:'UNKNOWN',tick:impactAudit.unresolved[0],
      reason:'unreproduced impact'};
    for(let i=1;i<positions.length;i++){
      const hit=proposed.get(i)??sweep(i,positions[i],radius);
      if(hit)return {opening,status:'HIT',tick:i,fraction:hit.fraction,surface:hit.surfaceId,
        chord:proposed.has(i)?'attempted':'recorded',...identify(tiles.get(hit.surfaceId),hit)};
    }
    return {opening,status:'NO_CONTACT',ticks:positions.length-1};
  }
  try{
    for(const {id,positions,pose} of tidalFleet(theme,seed)){
      const adapter=new Adapter();
      moving.push({adapter,pose});
      resources.push(add(adapter,id,positions));
    }
    column(-1,0);column(1,0);
    for(const opening of revise?[0,8,16,24].filter(x=>x>=original):[original]){
      const outcome=test(opening);
      trials.push(outcome);
      if(!outcome.editable)break;
    }
    const selected=trials.find(t=>t.status==='NO_CONTACT');
    return {format:'v2w-tidal-study/1',theme,seed,world:tidalVersion,scope:'recorded chords',
      startCell:first,endCell:last,trials,impactAudit,recommendation:selected?.opening??null,
      revision:selected?{theme:tidalKey(theme,selected.opening),seed}:null,
      interior:'UNKNOWN',coverageOutsideCorridor:'UNKNOWN'};
  }finally{
    fixed.dispose();
    for(const {adapter} of moving)adapter.dispose();
    for(const g of resources)g.dispose();
  }
}
