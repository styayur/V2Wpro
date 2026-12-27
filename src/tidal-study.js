import {BufferAttribute,BufferGeometry} from 'three';
import {tidalTile,tidalFleet,tidalSpawn,tidalVersion,tidalKey} from '../stream/tidal.js';
import {size} from '../stream/index.js';

// The motion adapter is supplied by the host. This module never loads code
// named by a trace and accepts only the versioned, bounded flight corridor.
const radius=3.2;
const local=(p,o)=>({x:p.x-o.x,y:p.y-o.y,z:p.z-o.z});
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
const point=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
function validate(t){
  if(t?.format!=='v2w-tidal-flight/1'||t.world!==tidalVersion||t.hz!==120||
    t.generator!=='v2w-stream/0.13.0-dev.1'||t.engine!=='jielliuq/0.10.0-dev.1'||
    (t.opening!==undefined&&![0,8,16,24].includes(t.opening))||
    t.seed!==(t.seed>>>0)||!['estuary','snowmelt'].includes(t.theme)||
    !Array.isArray(t.positions)||t.positions.length<2||t.positions.length>7201||
    !point(t.positions[0])||distance(t.positions[0],tidalSpawn(t.theme,t.seed).position)>.01)
    throw Error('Trace identity or spawn');
  for(const [i,p] of t.positions.entries())if(!point(p)||Math.abs(p.y)>1500||
    p.x<0||p.x>220||p.z>220||p.z< -2640||i&&distance(p,t.positions[i-1])>5)
    throw Error('Outside supported corridor at '+i);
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
  validate(trace);
  const {theme,seed,positions,opening:original=0}=trace;
  const fixed=new Adapter(),moving=[],resources=[],trials=[];
  const first=Math.floor(Math.min(...positions.map(p=>p.z))/size)-1;
  const last=Math.floor(Math.max(...positions.map(p=>p.z))/size)+1;
  // Retain the neighbouring cells and regenerate only the editable column.
  function column(x,opening){
    for(let z=first;z<=last;z++){
      const tile=tidalTile(theme,seed,x,z,false,opening);
      resources.push(add(fixed,x+','+z,tile.positions,x,z));
    }
  }
  function test(opening){
    column(0,opening);
    for(let i=1;i<positions.length;i++){
      const a=positions[i-1],b=positions[i];
      let hit=fixed.sweepSphere(a,b,radius);
      // Poses are translations, linearly interpolated within each tick.
      for(const {adapter,pose} of moving){
        const candidate=adapter.sweepSphere(local(a,pose(i-1)),local(b,pose(i)),radius);
        if(candidate&&(!hit||candidate.fraction<hit.fraction))hit=candidate;
      }
      if(hit)return {opening,status:'HIT',tick:i,fraction:hit.fraction,surface:hit.surfaceId};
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
      if(outcome.status==='NO_CONTACT'||!outcome.surface?.startsWith('0,'))break;
    }
    const selected=trials.find(t=>t.status==='NO_CONTACT');
    return {format:'v2w-tidal-study/1',theme,seed,world:tidalVersion,scope:'recorded chords',
      startCell:first,endCell:last,trials,recommendation:selected?.opening??null,
      revision:selected?{theme:tidalKey(theme,selected.opening),seed}:null,
      interior:'UNKNOWN',coverageOutsideCorridor:'UNKNOWN'};
  }finally{
    fixed.dispose();
    for(const {adapter} of moving)adapter.dispose();
    for(const g of resources)g.dispose();
  }
}
