// Weighted CSP with projected Gauss-Seidel sweeps. Keep the original discrete
// penalty as the primary objective. Metres only break ties after normalization.
const axes=[0,2];
const position=(o,k)=>o.position[k];
function contact(a,b,k){
  return Math.abs(position(a,k)-position(b,k))-a.extent[k]-b.extent[k];
}

export function optimizeLayout(doc,{relation,span,fit,signal,scope,maxIterations=16,timeoutMs=2000}){
  if(!Number.isInteger(maxIterations)||maxIterations<1||maxIterations>128||
     !Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>10000)throw RangeError('Optimization budget');
  const deadline=performance.now()+timeoutMs;
  const objects=doc.objects,ids=new Map(objects.map((o,i)=>[o.id,i]));
  if(scope!==undefined&&(!Array.isArray(scope)||!scope.length||scope.length>40||scope.some(id=>!ids.has(id))))
    throw RangeError('Optimization scope');
  const active=new Set(scope??ids.keys());
  const factors=doc.relations.map((edge,index)=>({edge,index,a:objects[ids.get(edge.from)],b:objects[ids.get(edge.to)]}))
    .sort((u,v)=>v.edge.priority*v.edge.confidence-u.edge.priority*u.edge.confidence||u.index-v.index);
  const hard=factors.filter(f=>f.edge.strength==='hard');
  const soft=factors.filter(f=>f.edge.strength==='soft');
  const regions=doc.regions.filter(r=>r.strength==='hard');
  const movable=o=>active.has(o.id)&&!o.locked;
  const read=()=>objects.map(o=>[...o.position,o.lift]);
  const write=state=>objects.forEach((o,i)=>{
    o.position=state[i].slice(0,3);
    if(state[i][3]===undefined)delete o.lift;else o.lift=state[i][3];
  });
  const start=read();
  // Keep extents separate from the serialized graph.
  const box=o=>({position:o.position,extent:[span(o,0),0,span(o,2)]});
  const houses=objects.filter(o=>o.kind==='hall');
  const pairs=houses.flatMap((a,i)=>houses.slice(i+1).map(b=>[a,b]));
  const intersects=(a,b)=>axes.every(k=>contact(box(a),box(b),k)<-.001);
  const protectedPairs=pairs.filter(([a,b])=>!intersects(a,b));
  const valid=()=>hard.every(({edge,a,b})=>relation(edge,a,b,false)===true)&&regions.every(r=>fit(r,false))&&
    objects.every(o=>axes.every(k=>Math.abs(o.position[k])<=720))&&protectedPairs.every(([a,b])=>!intersects(a,b));
  function score(){
    let penalty=0,residual=0,travel=0;
    const terms=soft.map(({edge,a,b,index})=>{
      const value=relation(edge,a,b,false),weight=edge.confidence*edge.priority;
      let error=null;
      if(value!==null){
        const u={...a,position:a.position.slice(),locked:false},v={...b,position:b.position.slice(),locked:false};
        relation(edge,u,v,true);
        const scale=Math.max(1,edge.gap,...axes.map(k=>span(a,k)+span(b,k)));
        error=value?0:Math.min(1,Math.hypot(...axes.map(k=>u.position[k]-a.position[k]),(u.lift??0)-(a.lift??0))/scale||1);
        residual+=weight*error;
      }
      if(!value)penalty+=weight;
      return {index,weight,error,status:value===null?'unverified':value?'satisfied':
        !movable(a)&&!movable(b)?'fixed endpoints':'conflict'};
    });
    objects.forEach((o,i)=>{travel+=Math.hypot(...axes.map(k=>o.position[k]-start[i][k]))});
    return {penalty,residual,travel,terms};
  }
  const initial=score(),candidates=[];
  let best=initial,state=start,steps=0;
  // Enumerate contact faces for a forest of adjacencies. A child may slide
  // along a face while preserving its hard directional relations. Backtrack
  // when another footprint blocks it. Ordering is stable even for ties.
  const links=soft.filter(({edge,a,b})=>edge.relation==='adjacent'&&edge.optimize!==false&&
    a.kind==='hall'&&b.kind==='hall'&&movable(b));
  const targets=new Set(links.map(f=>f.b));
  let probes=0;
  function attach(i,placed){
    if(i===links.length)return valid();
    const {a,b,edge}=links[i];
    if(!placed.has(a)||placed.has(b))return false;
    const original=b.position,options=[];
    for(const k of axes)for(const sign of [-1,1])for(const fraction of [0,.5,-.5,.95,-.95]){
      const j=2-k;
      b.position=original.slice();
      b.position[k]=a.position[k]+sign*(span(a,k)+span(b,k)+edge.gap);
      b.position[j]=a.position[j]+fraction*(span(a,j)+span(b,j));
      if(!relation(edge,a,b,false)||[...placed].some(o=>intersects(o,b)))continue;
      if(hard.some(f=>(f.a===b&&placed.has(f.b)||f.b===b&&placed.has(f.a))&&!relation(f.edge,f.a,f.b,false)))continue;
      options.push({pos:b.position,d:Math.hypot(...axes.map(t=>original[t]-b.position[t]))});
    }
    placed.add(b);
    for(const {pos} of options.sort((a,b)=>a.d-b.d)){
      signal?.throwIfAborted();
      if(performance.now()>deadline)throw Error('Optimization timeout');
      if(++probes>maxIterations*512)break;
      b.position=pos;
      if(attach(i+1,placed))return true;
    }
    placed.delete(b);
    b.position=original;
    return false;
  }
  if(links.length&&targets.size===links.length&&attach(0,new Set(houses.filter(o=>!targets.has(o))))){
    const s=score();
    candidates.push({mode:'contact',probes,penalty:s.penalty,residual:s.residual,travel:s.travel});
    if(s.penalty<best.penalty){best=s;state=read()}
  }
  // Alternate which endpoint is projected. In a tree, fixing parents first
  // lets a whole branch follow a displaced root in a single sweep.
  for(const mode of ['child','parent','balanced','reverse']){
    write(start);
    const sequence=mode==='reverse'?soft.toReversed():soft;
    for(let i=0;i<maxIterations;i++){
      signal?.throwIfAborted();
      if(performance.now()>deadline)throw Error('Optimization timeout');
      const previous=read();
      for(const {a,b,edge} of sequence){
        if(edge.optimize===false||(!movable(a)&&!movable(b)))continue;
        const u={...a,position:a.position.slice(),locked:!movable(a)},v={...b,position:b.position.slice(),locked:!movable(b)};
        if(mode==='child'&&movable(b)&&!['above','below'].includes(edge.relation))u.locked=true;
        if(relation(edge,u,v,true)!==false)continue;
        if(mode==='balanced'&&movable(a)&&movable(b)){
          for(const k of axes){
            const delta=(u.position[k]-a.position[k])*.5;
            a.position[k]+=delta;b.position[k]-=delta;
          }
        }else{a.position=u.position;b.position=v.position}
        if(u.lift!==undefined)a.lift=u.lift;
        if(v.lift!==undefined)b.lift=v.lift;
      }
      // Project hard factors back to feasibility, rejecting any remaining violation.
      for(const {edge,a,b} of hard)if(active.has(a.id)&&active.has(b.id))relation(edge,a,b,true);
      for(const r of regions)if(r.members.every(id=>active.has(id)))fit(r,true);
      steps++;
      const current=read();
      if(valid()){
        const s=score();
        candidates.push({mode,i,penalty:s.penalty,residual:s.residual,travel:s.travel});
        if(s.penalty<best.penalty||s.penalty===best.penalty&&s.penalty<initial.penalty&&
          (s.residual<best.residual||s.residual===best.residual&&s.travel<best.travel)){
          best=s;state=current;
        }
      }
      if(JSON.stringify(current)===JSON.stringify(previous))break;
    }
  }
  write(state);
  return {steps,probes,initial,best,candidates};
}
