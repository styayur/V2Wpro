import {branches,supportShifts} from './runout.js';
import {Vector3} from 'three';
import {tidalTile,tidalFleet} from './tidal.js';
import {size} from './field.js';
import {radius,local,validate,identify,add} from './tidal-geometry.js';
import {repairedTidalTile} from './repair-tile.js';
export {repairedTidalTile,parseTidalRepair} from './repair-tile.js';

// Project the origin onto a small intersection of half spaces. The dual
// increment is exact for one row. Only a converged feasible point can be
// submitted to the independent swept-sphere pass.
function project(bounds,cuts,cost){
  const rows=cuts.slice();
  for(let i=0;i<bounds.length;i++)for(const sign of [-1,1])rows.push({terms:[[i,sign]],rhs:-bounds[i]});
  const x=new Float64Array(bounds.length),dual=new Float64Array(rows.length);
  for(let pass=0;pass<600;pass++){
    let largest=0;
    for(let j=0;j<rows.length;j++){
      const {terms,rhs}=rows[j];
      let r=rhs,scale=0;
      for(const [i,v] of terms){r-=x[i]*v;scale+=v*v/cost[i]}
      if(scale<1e-12)return null;
      const d=Math.max(-dual[j],r/scale);
      largest=Math.max(largest,Math.abs(d));
      dual[j]+=d;
      for(const [i,v] of terms)x[i]+=d*v/cost[i];
    }
    if(largest<1e-8)return x;
  }
  return null;
}
// A vertical change to the arch silhouette and a change to player intent
// have separate costs. Keep the two inner tips at least 4 m apart at their
// centre points and limit distortion between neighbours in the same bank.
function structure(owners,opening){
  const cuts=[];
  for(const {index:i,cell,side,rib} of owners.values()){
    if(rib===0&&!opening)cuts.push({terms:[[i,side]],rhs:-1});
    for(const o of owners.values())if(o.cell===cell&&o.side===side&&o.rib===rib+1){
      for(const sign of [-1,1])for(const axis of [0,1])
        cuts.push({terms:[[i+axis,sign],[o.index+axis,-sign]],rhs:axis?-3:-4});
    }
  }
  return cuts;
}
// One Float32 rewrite at local tile coordinates can move a vertex by tens
// of micrometres. Rebuild the actual mesh and replay even after this guard.
const guard=.0001;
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
export function repairTidalFlights(traces,Adapter,{steering=0,margin=.02,liftCost=1.5,steeringCost=1,runout=0}={}){
  if(!Array.isArray(traces)||!traces.length||traces.length>6||
      !Number.isInteger(runout)||runout<0||runout>48||runout>0&&steering!==0||
      ![liftCost,steeringCost].every(c=>Number.isFinite(c)&&c>=.25&&c<=8)||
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
  const probes=runout?branches(runs,runout):[];
  if(!probes)return empty('runout outside supported corridor');
  for(const {end} of probes){first=Math.min(first,end.z);last=Math.max(last,end.z)}
  const base={format:runout?'v2w-tidal-repair/2':'v2w-tidal-repair/1',theme,seed,opening};
  const fixed=new Adapter(),cells=new Map(),moving=[],owners=new Map(),contacts=[];
  const bounds=Array(2*runs.length).fill(steering),cost=bounds.map(()=>steeringCost);
  const cuts=[],order=[];
  let solution=new Float64Array(bounds.length),edits=[],fallback=false;
  function load(x,z,repair){
    const id=x+','+z;
    const t=repair?repairedTidalTile(theme,seed,x,z,false,repair):tidalTile(theme,seed,x,z,false,opening);
    const previous=cells.get(id);
    const geometry=add(fixed,id,t.positions,x,z);
    cells.set(id,{geometry,positions:t.positions,spans:t.spans,origin:{x:x*size,y:0,z:z*size}});
    previous?.geometry.dispose();
  }
  function sweep(a,b,r,tick,tube=false){
    let hit=fixed.sweepSphere(a,b,r);
    for(const {pose,adapter} of moving){
      // The fleet has |a| <= hypot(9·.31², 4·.52², 24·.25²).
      // Bound deviation from a straight relative chord by |a| / (8·120²).
      const h=adapter.sweepSphere(local(a,pose(tick-1)),local(b,pose(tick)),r+(tube?.00002:0));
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
      const missing=r+margin+guard-gap;
      cuts.push({terms,rhs:current+missing,
        step:current+Math.min(missing,.35*Math.hypot(n.x,n.y))});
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
      function clears(candidate,{adapter,index,cell}){
        const delta={x:solution[index]-candidate[index],y:solution[index+1]-candidate[index+1]};
        for(const [i,run] of runs.entries()){
          function relative(p,t){
            const s=shifted(p,t,i,candidate);
            return {x:s.x+delta.x,y:s.y+delta.y,z:s.z};
          }
          for(let t=1;t<run.positions.length;t++){
            const a=run.positions[t-1],b=run.positions[t],z=a.z-size*cell;
            if(z< -10||z>size+10)continue;
            const start=relative(a,t-1),attempt=run.index.get(t);
            const r=radius+margin+guard;
            if(adapter.sweepSphere(start,relative(b,t),r))return false;
            if(attempt&&adapter.sweepSphere(start,relative(attempt.target,t),
              r+(attempt.envelope==='shield'?.06:0)))return false;
          }
        }
        return true;
      }
      const ordered=x=>order.every(c=>c.terms.reduce((s,[i,v])=>s+v*x[i],0)>=c.rhs);
      let best=solution;
      function shorten(indices,affected){
        const start=best;
        let low=0,high=1;
        for(let step=0;step<11;step++){
          const mid=(low+high)/2;
          const candidate=start.slice();
          for(const i of indices)candidate[i]*=mid;
          if(ordered(candidate)&&affected.every(r=>clears(candidate,r))){
            best=candidate;
            high=mid;
          }else low=mid;
        }
      }
      shorten([...solution.keys()],ribs);
      // Each active rib can have its own slack. Preserve the common course
      // offset while eliminating excess motion on the other side of an arch.
      if(ribs.length>1||steering>0)
        for(const rib of ribs)shorten([rib.index,rib.index+1],[rib]);
      // A capped step can pin one coordinate to its bound, producing a
      // poor direction. Rotate in cost-normalized XY and only accept a
      // lower-cost feasible ray. The unmodified neighbours remain fixed.
      if(fallback)for(const rib of ribs){
        const i=rib.index,sy=Math.sqrt(cost[i+1]);
        const initial=best;
        for(const angle of [-.65,.65,-.32,.32]){
          const x=initial[i],y=initial[i+1]*sy,candidate=initial.slice();
          candidate[i]=x*Math.cos(angle)-y*Math.sin(angle);
          candidate[i+1]=(x*Math.sin(angle)+y*Math.cos(angle))/sy;
          if(Math.abs(candidate[i])>bounds[i]||Math.abs(candidate[i+1])>bounds[i+1]||
            !ordered(candidate)||!clears(candidate,rib))continue;
          const saved=best;
          best=candidate;
          shorten([i,i+1],[rib]);
          if(Math.hypot(best[i],sy*best[i+1])>=Math.hypot(saved[i],sy*saved[i+1]))best=saved;
        }
      }
      if(best===solution)return false;
      solution=best;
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
        bounds.push(4,3);cost.push(1,liftCost);
      }
    }
    if(probes.length){
      edits=supportShifts(owners,cells,probes,Adapter,margin+guard,6500);
      if(!edits)return empty('runout exceeds local bounds',contacts);
      for(const cell of new Set(edits.map(e=>e.cell)))load(0,cell,{...base,edits});
    }else order.push(...structure(owners,opening));
    solution=new Float64Array(bounds.length);
    for(let iteration=0;iteration<=16;iteration++){
      let collisions=0,checked=0;
      const challenge={margin:margin+.05,witness:null};
      for(const [i,{positions,index}] of runs.entries()){
        for(let tick=1;tick<positions.length;tick++){
          const a=shifted(positions[tick-1],tick-1,i,solution);
          const attempt=index.get(tick);
          const endpoints=[[positions[tick],radius]];
          if(attempt)endpoints.push([attempt.target,radius+(attempt.envelope==='shield'?.06:0)]);
          for(const [end,r] of endpoints){
            const b=shifted(end,tick,i,solution);
            checked++;
            const h=sweep(a,b,r+margin,tick,true);
            if(!h){
              // A separate perturbation budget is a sensitivity probe. An
              // intersection here never substitutes for a nominal failure.
              if(!challenge.witness&&!collisions&&sweep(a,b,r+challenge.margin,tick,true)){
                challenge.witness={run:i,tick,chord:attempt?.target===end?'intended':'recorded'};
              }
              continue;
            }
            if(probes.length)return empty('runout conflicts with recorded chords',contacts);
            const who=owner(h);
            if(!who||!owners.has(who.feature))return empty('unattributed collision',contacts);
            if(++collisions>96||cuts.length>=512||!constrain(h,who,a,b,tick,r,i))
              return empty('insufficient separation evidence',contacts);
          }
        }
      }
      if(!collisions){
        if(!probes.length&&!refined&&owners.size){
          refined=true;
          if(shrink()){apply();continue}
        }
        if(order.some(c=>c.terms.reduce((s,[i,v])=>s+v*solution[i],0)<c.rhs-1e-7))
          return empty('structural limit',contacts);
        let forecast;
        if(probes.length){
          forecast={kind:'constant velocity',ticks:runout,branches:probes.length,checked:0,
            challenge:{margin:challenge.margin,witness:null}};
          for(const {run,tick,point,r} of probes)for(let j=1;j<=runout;j++){
            const a=point(j-1),b=point(j);
            if(sweep(a,b,r+margin,tick+j,true))return empty('runout contact',contacts);
            forecast.checked++;
            if(!forecast.challenge.witness&&sweep(a,b,r+challenge.margin,tick+j,true))
              forecast.challenge.witness={run,tick:tick+j,chord:'projected',from:tick};
          }
        }
        const guidance=runs.map((_,i)=>({x:solution[2*i],y:solution[2*i+1]}));
        const assisted=guidance.some(g=>Math.hypot(g.x,g.y)>1e-8);
        return {status:assisted?'GUIDANCE':edits.length?'REPAIRED':'UNCHANGED',
          contacts,repair:edits.length?{...base,edits}:null,guidance,checked,iteration,
          ...(forecast&&{forecast}),
          objective:forecast?edits.reduce((s,e)=>s+e.shift**2,0):solution.reduce((s,v,i)=>s+v*v*cost[i],0),
          tube:{margin,challenge,liftCost,steeringCost,fallback}};
      }
      solution=project(bounds,[...order,...cuts],cost);
      if(!solution){
        // A glancing edge can make the first plane require a huge
        // translation. Advance by at most 35 cm along its in-plane normal,
        // recompute exact witnesses, then retry the full tube. Keep all
        // prior step inequalities and never accept a partial step as clear.
        fallback=true;
        for(const c of cuts)c.rhs=c.step;
        solution=project(bounds,[...order,...cuts],cost);
        if(!solution)return empty('no feasible local step',contacts);
      }
      for(let i=0;i<solution.length;i++)solution[i]=Math.min(bounds[i],Math.max(-bounds[i],solution[i]));
      apply();
    }
    return empty('iteration limit',contacts);
  }finally{
    fixed.dispose();
    for(const {geometry} of cells.values())geometry.dispose();
    for(const {adapter,geometry} of moving){adapter.dispose();geometry.dispose()}
  }
}
