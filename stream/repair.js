import {Vector3} from 'three';
import {tidalTile,tidalFleet} from './tidal.js';
import {size} from './field.js';
import {radius,local,validate,identify,add} from './tidal-geometry.js';
import {repairedTidalTile} from './repair-tile.js';
export {repairedTidalTile,parseTidalRepair} from './repair-tile.js';

// Project the origin onto a small intersection of half spaces. The dual
// increment is exact for one row. Only a converged feasible point can be
// submitted to the independent swept-sphere pass.
function project(bounds,cuts){
  const rows=cuts.slice();
  for(let i=0;i<bounds.length;i++)for(const sign of [-1,1])rows.push({terms:[[i,sign]],rhs:-bounds[i]});
  const x=new Float64Array(bounds.length),dual=new Float64Array(rows.length);
  for(let pass=0;pass<600;pass++){
    let largest=0;
    for(let j=0;j<rows.length;j++){
      const {terms,rhs}=rows[j];
      let r=rhs,scale=0;
      for(const [i,v] of terms){r-=x[i]*v;scale+=v*v}
      if(scale<1e-12)return null;
      const d=Math.max(-dual[j],r/scale);
      largest=Math.max(largest,Math.abs(d));
      dual[j]+=d;
      for(const [i,v] of terms)x[i]+=d*v;
    }
    if(largest<1e-8)return x;
  }
  return null;
}
const ready=(p)=>p&&[p.x,p.y,p.z].every(Number.isFinite);
function weight(tick){
  const s=Math.min(tick/240,1);
  return s*s*(3-2*s);
}
const shifted=(p,t,i,v)=>({x:p.x+weight(t)*v[2*i],y:p.y+weight(t)*v[2*i+1],z:p.z});
const empty=(reason,contacts=[])=>({status:'UNRESOLVED',reason,contacts,repair:null,guidance:[]});

// No file-controlled engine names or geometry are executed. Each attempt must
// first reproduce on the historical world. Never reinterpret a shield bounce
// as the player's intended endpoint.
export function repairTidalFlights(traces,Adapter,{steering=0,margin=.02}={}){
  if(!Array.isArray(traces)||!traces.length||traces.length>6||
      !Number.isFinite(steering)||steering<0||steering>2||!Number.isFinite(margin)||margin<.005||margin>.5)
    throw RangeError('Repair limits');
  const {theme,seed,opening=0}=traces[0];
  let first=0,last=0;
  const runs=traces.map(t=>{
    const {impacts,index}=validate(t);
    if(t.theme!==theme||t.seed!==seed||(t.opening??0)!==opening||t.truncated!==false||
      t.engine!=='jielliuq/0.10.0'||t.generator!=='v2w-stream/0.13.0')throw Error('Mismatched or incomplete flight');
    for(const p of t.positions){first=Math.min(first,p.z);last=Math.max(last,p.z)}
    return {positions:t.positions,impacts,index};
  });
  if(runs.some(r=>r.impacts.length!==r.index.size))return empty('missing intent');
  const base={format:'v2w-tidal-repair/1',theme,seed,opening};
  const fixed=new Adapter(),cells=new Map(),moving=[],owners=new Map(),contacts=[];
  const cuts=[],bounds=Array(2*runs.length).fill(steering);
  let solution=new Float64Array(bounds.length),edits=[];
  function load(x,z,repair){
    const id=x+','+z;
    const t=repair?repairedTidalTile(theme,seed,x,z,false,repair):tidalTile(theme,seed,x,z,false,opening);
    const previous=cells.get(id);
    const geometry=add(fixed,id,t.positions,x,z);
    cells.set(id,{geometry,positions:t.positions,spans:t.spans,origin:{x:x*size,y:0,z:z*size}});
    previous?.geometry.dispose();
  }
  function sweep(a,b,r,tick){
    let hit=fixed.sweepSphere(a,b,r);
    for(const {pose,adapter} of moving){
      const h=adapter.sweepSphere(local(a,pose(tick-1)),local(b,pose(tick)),r);
      if(h&&(!hit||h.fraction<=hit.fraction+1e-9))hit=h;
    }
    return hit;
  }
  function owner(hit){
    const {feature}=identify(cells.get(hit.surfaceId),hit);
    const parts=feature?.split('.');
    if(parts?.length!==6||parts[2]!=='tidal')return null;
    const [cell,side,rib]=parts.slice(3).map(Number);
    return {feature,cell,side,rib};
  }
  function constrain(hit,who,a,b,tick,r,run){
    if(!ready(hit.point)||!Number.isFinite(hit.fraction)||hit.fraction<0||hit.fraction>1)return false;
    const n=new Vector3().copy(a).lerp(b,hit.fraction).sub(hit.point);
    if(n.lengthSq()<1e-12)return false;
    n.normalize();
    const k=owners.get(who.feature).index;
    // Fix one separating plane at the contact. Both endpoints must lie on
    // its safe side. Other triangles are discovered by the next exact sweep.
    for(const [p,t] of [[a,tick-1],[b,tick]]){
      const q=weight(t);
      const terms=[[k,-n.x],[k+1,-n.y]];
      if(steering>0)terms.push([run*2,n.x*q],[run*2+1,n.y*q]);
      const gap=n.dot(new Vector3().copy(p).sub(hit.point));
      const current=terms.reduce((sum,[i,v])=>sum+v*solution[i],0);
      cuts.push({terms,rhs:r+margin-gap+current});
    }
    return true;
  }
  // A tangent plane can overestimate the shift near a rounded swept edge.
  // Isolate the affected lofts once, moving the probe by the opposite rigid
  // translation. Retain only measured clear upper endpoints of the line search.
  function shrink(){
    const ribs=[];
    try{
      for(const {feature,cell,index} of owners.values()){
        const tile=cells.get('0,'+cell);
        const span=tile.spans.find(s=>s.id===feature);
        const adapter=new Adapter();
        const raw=tile.positions.slice(span.first*3,span.end*3);
        const geometry=add(adapter,feature,raw,0,cell);
        ribs.push({adapter,geometry,index,cell});
      }
      function clears(scale){
        const candidate=solution.map(v=>v*scale);
        for(const {adapter,index,cell} of ribs){
          // Current mesh is translated by the full proposal. Move the
          // pilot toward it by the shift being removed.
          const delta={x:(1-scale)*solution[index],y:(1-scale)*solution[index+1]};
          for(const [i,run] of runs.entries()){
            function relative(p,t){
              const s=shifted(p,t,i,candidate);
              return {x:s.x+delta.x,y:s.y+delta.y,z:s.z};
            }
            for(let t=1;t<run.positions.length;t++){
              // A reported attempt is at most 5 m from the preceding point.
              const a=run.positions[t-1],b=run.positions[t],z=a.z-size*cell;
              if(z< -10||z>size+10)continue;
              const start=relative(a,t-1),attempt=run.index.get(t);
              if(adapter.sweepSphere(start,relative(b,t),radius+margin))return false;
              if(attempt&&adapter.sweepSphere(start,relative(attempt.target,t),
                radius+margin+(attempt.envelope==='shield'?.06:0)))return false;
            }
          }
        }
        return true;
      }
      if(!clears(1))return false;
      let low=0,high=1;
      for(let step=0;step<11;step++){
        const mid=(low+high)/2;
        if(clears(mid))high=mid;
        else low=mid;
      }
      if(high===1)return false;
      solution=solution.map(v=>v*high);
      return true;
    }finally{
      for(const {geometry,adapter} of ribs){adapter.dispose();geometry.dispose()}
    }
  }
  function apply(){
    edits=Array.from(owners.values(),({index,cell,side,rib})=>({
      cell,side,rib,shift:solution[index],lift:solution[index+1]}));
    for(const cell of new Set(edits.map(e=>e.cell)))load(0,cell,{...base,edits});
  }
  let refined=false;
  try{
    for(let z=Math.floor(first/size)-1;z<=Math.floor(last/size)+1;z++)
      for(const x of [-1,0,1])load(x,z);
    for(const {id,positions,pose} of tidalFleet(theme,seed)){
      const adapter=new Adapter();
      moving.push({adapter,pose,geometry:add(adapter,id,positions)});
    }
    for(const [i,{positions,index}] of runs.entries())for(const [tick,attempt] of index){
      const h=sweep(positions[tick-1],attempt.target,radius+(attempt.envelope==='shield'?.06:0),tick);
      if(!h)return empty('unreproduced impact',contacts);
      const who=owner(h);
      contacts.push({run:i,tick,feature:who?.feature??null,envelope:attempt.envelope,
        intended:{...attempt.target},actual:{...positions[tick]}});
      if(!who)return empty('uneditable or ambiguous owner',contacts);
      if(!owners.has(who.feature)){
        if(owners.size>=24)return empty('owner limit',contacts);
        owners.set(who.feature,{...who,index:bounds.length});
        bounds.push(4,3);
      }
    }
    solution=new Float64Array(bounds.length);
    for(let iteration=0;iteration<=16;iteration++){
      let collisions=0,checked=0;
      for(const [i,{positions,index}] of runs.entries()){
        for(let tick=1;tick<positions.length;tick++){
          const a=shifted(positions[tick-1],tick-1,i,solution);
          const attempt=index.get(tick);
          const endpoints=[[positions[tick],radius]];
          if(attempt)endpoints.push([attempt.target,radius+(attempt.envelope==='shield'?.06:0)]);
          for(const [end,r] of endpoints){
            const b=shifted(end,tick,i,solution);
            checked++;
            const h=sweep(a,b,r,tick);
            if(!h)continue;
            const who=owner(h);
            if(!who||!owners.has(who.feature))return empty('unattributed collision',contacts);
            if(++collisions>96||cuts.length>=512||!constrain(h,who,a,b,tick,r,i))
              return empty('insufficient separation evidence',contacts);
          }
        }
      }
      if(!collisions){
        if(!refined&&owners.size){
          refined=true;
          if(shrink()){apply();continue}
        }
        const guidance=runs.map((_,i)=>({x:solution[2*i],y:solution[2*i+1]}));
        const assisted=guidance.some(g=>Math.hypot(g.x,g.y)>1e-8);
        return {status:assisted?'GUIDANCE':edits.length?'REPAIRED':'UNCHANGED',
          contacts,repair:edits.length?{...base,edits}:null,guidance,checked,iteration,
          objective:solution.reduce((s,v)=>s+v*v,0)};
      }
      solution=project(bounds,cuts);
      if(!solution)return empty('infeasible local bounds',contacts);
      apply();
    }
    return empty('iteration limit',contacts);
  }finally{
    fixed.dispose();
    for(const {geometry} of cells.values())geometry.dispose();
    for(const {adapter,geometry} of moving){adapter.dispose();geometry.dispose()}
  }
}
