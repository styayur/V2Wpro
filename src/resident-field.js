import {Triangle,Vector3} from 'three';
import {size} from '../stream/index.js';
import {outside,coordinatesPerGroup} from './tile-index.js';

const at=v=>Math.floor(v/size);
const valid=v=>Number.isFinite(v)&&Math.abs(v)<1e6;
const point=p=>Array.isArray(p)&&p.length===3&&valid(p[0])&&valid(p[1])&&valid(p[2]);

// Static unsigned distance to the *specified* resident triangles. An owner
// can extend over a tile edge, so use its actual bounds for every query.
// Coverage and solid occupancy are different questions.
export function residentField(tiles,epoch,active,{cell=4,range=40,capacity=4096}={}){
  if(!Number.isFinite(cell)||cell<.125||cell>range||!Number.isFinite(range)||range>100||
    !Number.isSafeInteger(capacity)||capacity<1||capacity>65536)throw RangeError('Field budget');
  const seen=new Set(tiles.map(t=>t.x+','+t.z));
  const cells=new Map();
  const query=new Vector3(),closest=new Vector3(),triangle=new Triangle();
  let hits=0,misses=0;
  function covers(p){
    for(let i=at(p[0]-range);i<=at(p[0]+range);i++)
      for(let j=at(p[2]-range);j<=at(p[2]+range);j++)if(!seen.has(i+','+j))return false;
    return true;
  }
  function exact(p){
    let d=range;
    for(const {x,z,positions:a,box,groups} of tiles){
      query.set(p[0]-x*size,p[1],p[2]-z*size);
      if(outside(box,0,query,d))continue;
      for(let start=0,k=0;start<a.length;start+=coordinatesPerGroup,k+=6){
        if(outside(groups,k,query,d))continue;
        for(let i=start,end=Math.min(start+coordinatesPerGroup,a.length);i<end;i+=9){
          triangle.a.fromArray(a,i);triangle.b.fromArray(a,i+3);triangle.c.fromArray(a,i+6);
          triangle.closestPointToPoint(query,closest);
          d=Math.min(d,closest.distanceTo(query));
        }
      }
    }
    return d;
  }
  function sample(p,time,refine=false){
    if(!point(p)||typeof refine!=='boolean')throw RangeError('Field input');
    const obstacles=active(epoch,time);
    const unknown={epoch,status:'UNKNOWN',sign:'unknown',lower:null,upper:null};
    if(!covers(p))return unknown;
    const q=p.map(v=>Math.round(v/cell)*cell);
    let value,error=0;
    if(refine||!covers(q)){
      value=exact(p);
    }else{
      const key=q.join(',');
      value=cells.get(key);
      if(value===undefined){
        value=exact(q);
        if(!Number.isFinite(value))return unknown;
        if(cells.size===capacity)cells.delete(cells.keys().next().value);
        cells.set(key,value);
        misses++;
      }else hits++;
      error=Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]);
    }
    if(!Number.isFinite(value))return unknown;
    // The static field is 1-Lipschitz. Timed spheres are evaluated directly
    // and are never stored in the static samples.
    let signed=Infinity;
    for(const {center:c,radius} of obstacles){
      signed=Math.min(signed,Math.hypot(c[0]-p[0],c[1]-p[1],c[2]-p[2])-radius);
    }
    const lower=Math.max(0,Math.min(value-error,signed));
    const upper=Math.max(0,Math.min(value<range?value+error:Infinity,signed));
    return {epoch,status:'RESIDENT',sign:signed<0?'inside-sphere':'unknown',lower,
      upper:Number.isFinite(upper)?upper:null};
  }
  return Object.freeze({epoch,sample,stats:()=>({tiles:tiles.length,cells:cells.size,hits,misses})});
}
