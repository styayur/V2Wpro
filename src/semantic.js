import {optimizeLayout} from './joint.js';
// Semantic coordinates use metres, +X east, +Z south, +Y up.
// Migration retains the original source records, intent, shots and IDs.
import {readScene,compileScene,scene,addBrief} from './scene.js';
import {boundDocument} from './morph.js';
import {readProject} from './project.js';

export const semanticVersion='v2w-semantic/1';
const id=/^[a-z][a-z0-9_-]{0,36}$/i;
const confidence=x=>Number.isFinite(x)&&x>=0&&x<=1;
const bounded=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const vec=a=>Array.isArray(a)&&a.length===3&&a.every(x=>bounded(x,-1e6,1e6));
const hardKinds=['west','east','north','south','adjacent','overlaps','contains','flows','route','connects','separate','distance','disconnected','crosses','above','below'];
const observed=['occludes','faces','bank','supports','passable','moves-relative'];
const check=(test,msg)=>{if(!test)throw Error('Semantic · '+msg)};
export function migrate(input){
  if(input?.version===semanticVersion)return structuredClone(validateSemantic(input));
  const g=structuredClone(readScene(input));
  return {version:semanticVersion,seed:g.seed,theme:g.theme,intent:g.intent,sources:g.sources,shots:g.shots,
    objects:g.nodes.map(n=>({...n,subtype:n.kind,shape:'box',material:null,motion:null,locked:false})),
    relations:g.edges.map(e=>({...e,strength:['west','east','north','south','flows','route'].includes(e.relation)?'hard':'soft',
      priority:50,source:0,gap:0})),regions:[],constraints:[],measurements:[]};
}
export function toScene(doc){
  validateSemantic(doc);
  return graph(doc);
}
function graph(doc){
  const {seed,theme,intent,sources,shots}=doc;
  const nodes=doc.objects.map(({id,kind,position,scale,yaw,source,evidence,confidence,unknown})=>
    ({id,kind,position,scale,yaw,source,evidence,confidence,unknown}));
  const edges=doc.relations.filter(e=>!['connects','separate','distance','disconnected','crosses','above','below','supports','passable','moves-relative'].includes(e.relation))
    .map(({from,to,relation,confidence})=>({from,to,relation,confidence}));
  return {version:'v2w-scene/1',seed,theme,intent,sources,shots,nodes,edges};
}
export function validateSemantic(d){
  boundDocument(d);
  check(d?.version===semanticVersion&&JSON.stringify(d).length<=60000,'version / budget');
  for(const [k,max] of Object.entries({objects:40,relations:128,constraints:64,regions:24,measurements:200}))
    check(Array.isArray(d[k])&&d[k].length<=max,k);
  readScene(graph(d));
  check(!Object.hasOwn(d.intent,'galleries')&&!Object.hasOwn(d.intent,'paths'),'paths require relations');
  const objectIds=new Set(d.objects.map(o=>o.id)),ids=new Set(objectIds);
  for(const o of d.objects){
    if(o.origin!==undefined)check(['specified','inferred','procedural','observed','unknown'].includes(o.origin),'origin');
    if(o.candidates!==undefined)check(Array.isArray(o.candidates)&&o.candidates.length>0&&o.candidates.length<=8&&
      o.candidates.every(k=>typeof k==='string'&&k.length<=80),'candidate types');
    if(o.uncertainty!==undefined)check(o.uncertainty&&['scale','yaw'].every(k=>
      o.uncertainty[k]===null||bounded(o.uncertainty[k],0,1e6)),'uncertainty');
    if(o.lift!==undefined)check(['hall','plaza'].includes(o.kind)&&bounded(o.lift,0,180),'raised floor');
    check(typeof o.subtype==='string'&&o.subtype.length<=80&&typeof o.locked==='boolean'&&
      ['box','plane','hull','unknown'].includes(o.shape),'object type');
    check(o.material===null||typeof o.material==='string'&&o.material.length<=80,'material');
    if(o.support!==undefined)check(Array.isArray(o.support)&&o.support.length>0&&o.support.length<=8&&o.support.every(r=>
      Number.isInteger(r.source)&&d.sources[r.source]&&confidence(r.confidence)&&typeof r.evidence==='string'&&r.evidence.length<=380&&
      ['specified','inferred','procedural','observed','unknown'].includes(r.origin)),'support');
    check(o.motion===null||vec(o.motion.linear)&&vec(o.motion.angular),'motion');
  }
  for(const e of d.relations){
    if(e.supportConfidence!==undefined)check(confidence(e.supportConfidence),'edge support');
    if(e.optimize!==undefined)check(typeof e.optimize==='boolean','optimization');
    if(e.sources!==undefined)check(Array.isArray(e.sources)&&e.sources.length<=8&&e.sources.every(k=>Number.isInteger(k)&&d.sources[k]),'edge sources');
    check(e.from!==e.to&&ids.has(e.from)&&ids.has(e.to)&&[...hardKinds,...observed].includes(e.relation),'relation');
    check(['hard','soft'].includes(e.strength)&&confidence(e.confidence)&&Number.isInteger(e.source)&&d.sources[e.source]&&
      bounded(e.priority,0,100)&&bounded(e.gap,0,600),'priority / evidence');
    if(e.relation==='distance')check(bounded(e.maxGap??e.gap,e.gap,2000),'distance range');
    check(e.strength==='soft'||hardKinds.includes(e.relation),'unimplemented hard relation '+e.relation);
  }
  for(const r of d.regions){
    check(typeof r.id==='string'&&id.test(r.id)&&!ids.has(r.id)&&typeof r.kind==='string'&&r.kind.length<=60&&
      Array.isArray(r.members)&&r.members.every(k=>objectIds.has(k))&&vec(r.min)&&vec(r.max)&&
      r.min.every((n,k)=>n<r.max[k])&&['hard','soft'].includes(r.strength),'region');
    ids.add(r.id);
  }
  for(const c of d.constraints){
    check(['count','clearance','height','static','exclude'].includes(c.kind)&&
      ['hard','soft'].includes(c.strength)&&typeof c.target==='string'&&bounded(c.value,0,1000),'constraint');
    if(c.kind==='count')check(Number.isInteger(c.value),'count');
    if(c.kind==='count'||c.kind==='exclude')check(['bend','hall','plaza','grove','rock','beacon','waypoint'].includes(c.target)||
      d.objects.some(n=>n.subtype===c.target),'unknown category '+c.target);
    if(!['count','exclude'].includes(c.kind))check(d.objects.some(o=>o.id===c.target),'constraint target');
  }
  return d;
}
function span(o,k){
  const c=Math.abs(Math.cos(o.yaw)),s=Math.abs(Math.sin(o.yaw));
  return .5*(o.scale[k]*c+o.scale[2-k]*s);
}
const axis={west:0,east:0,north:2,south:2};
// Resolve a bounded set of plan inequalities. A frozen endpoint cannot drift.
// Validate after the last pass so a cyclic or overconstrained plan fails closed.
function relation(e,a,b,move){
  const apply=(k,value)=>{
    const delta=value-a.position[k];
    if(Math.abs(delta)<1e-5)return true;
    if(move){
      if(!a.locked)a.position[k]=value;
      else if(!b.locked)b.position[k]-=delta;
    }
    return false;
  };
  const {relation:r,gap}=e;
  if(r==='disconnected')return e.strength==='hard'?true:null; // Transitive check in solve().
  if(r==='above'||r==='below'){
    if(r==='below')[a,b]=[b,a];
    if(!['hall','plaza'].includes(a.kind)||!['hall','plaza'].includes(b.kind))return null;
    const required=(b.lift??0)+(b.kind==='hall'?b.scale[1]+3:1)+gap+5;
    if((a.lift??0)>=required)return true;
    if(move&&!a.locked&&required<=180)a.lift=required;
    return false;
  }
  if(r==='distance'){
    const dx=a.position[0]-b.position[0],dz=a.position[2]-b.position[2],len=Math.hypot(dx,dz);
    const target=Math.max(gap,Math.min(e.maxGap??gap,len));
    if(Math.abs(target-len)<1e-5)return true;
    apply(0,b.position[0]+target*(len?dx/len:1));
    apply(2,b.position[2]+target*(len?dz/len:0));
    return false;
  }
  if(r==='connects'||r==='crosses')return Math.hypot(...[0,2].map(k=>a.position[k]-b.position[k]))>=1;
  if(r==='flows'||r==='route')return r==='flows'?a.position[2]<b.position[2]:a.position[2]>b.position[2];
  if(Object.hasOwn(axis,r)){
    const k=axis[r],sign=r==='west'||r==='north'?-1:1;
    // A zero gap preserves the point-based v1 predicate.
    const min=gap?span(a,k)+span(b,k)+gap:.001;
    return sign*(a.position[k]-b.position[k])>=min-1e-6||apply(k,b.position[k]+sign*min);
  }
  if(!['contains','overlaps','adjacent','separate'].includes(r))return null;
  const [i,j]=[0,2].sort((x,y)=>Math.abs(a.position[y]-b.position[y])-Math.abs(a.position[x]-b.position[x]));
  let ok=true;
  for(const k of [i,j]){
    const delta=a.position[k]-b.position[k],sum=span(a,k)+span(b,k);
    if(r==='separate'&&[0,2].some(t=>Math.abs(a.position[t]-b.position[t])>=span(a,t)+span(b,t)+gap-1e-6))return true;
    if(r==='separate'&&k!==i)continue;
    const limit=r==='contains'?span(a,k)-span(b,k)-gap:sum-.01;
    if(limit<0)return false;
    const value=(r==='adjacent'&&k===i)||r==='separate'?sum+gap:Math.min(Math.abs(delta),limit);
    ok=apply(k,b.position[k]+(Math.sign(delta)||1)*value)&&ok;
  }
  return ok;
}
// A breadth-first witness contains just the implicated path plus the
// contradictory edge. Disconnection is scoped to explicit deck topology.
function witnesses(edges){
  const results=[];
  for(const names of [['west','east'],['north','south','flows','route'],['above','below'],['connects','crosses','disconnected']]){
    const deck=names[0]==='connects',adj=new Map();
    function link(a,b,i){
      if(!adj.has(a))adj.set(a,[]);
      adj.get(a).push([b,i]);
    }
    for(const [i,e] of edges.entries()){
      if(e.strength!=='hard'||!names.includes(e.relation)||e.relation==='disconnected')continue;
      const reverse=!deck&&names.indexOf(e.relation)%2;
      link(reverse?e.to:e.from,reverse?e.from:e.to,i);
      if(deck)link(e.to,e.from,i);
    }
    for(const [i,e] of edges.entries()){
      if(e.strength!=='hard'||!names.includes(e.relation)||deck&&e.relation!=='disconnected')continue;
      const reverse=!deck&&names.indexOf(e.relation)%2;
      const target=reverse?e.to:e.from,start=reverse?e.from:e.to;
      const queue=[[start,[]]],seen=new Set([start]);
      for(const [id,route] of queue){
        if(id===target){
          results.push({reason:deck?'connected deck path':'direction cycle',edges:[i,...route],
            suggestion:{index:i,change:{strength:'soft'}}});
          break;
        }
        for(const [next,k] of adj.get(id)??[])if(!seen.has(next)){seen.add(next);queue.push([next,[...route,k]])}
      }
      if(results.length)break;
    }
  }
  return results;
}
export function solve(input,{signal,joint=false,...options}={}){
  const d=structuredClone(validateSemantic(input)),lookup=new Map(d.objects.map(o=>[o.id,o]));
  const order=d.relations.slice().sort((a,b)=>b.priority-a.priority);
  const warnings=[],failures=[],record=(c,why)=>(c.strength==='hard'?failures:warnings).push(why);
  const conflicts=witnesses(d.relations);
  for(const c of conflicts)failures.push(c.reason+' #'+c.edges.join(','));
  const fit=(region,move)=>{
    let ok=true;
    for(const key of region.members){
      const o=lookup.get(key);check(o,'region member');
      for(const k of [0,2]){
        const lo=region.min[k]+span(o,k),hi=region.max[k]-span(o,k);
        if(lo>hi)return false;
        const value=Math.max(lo,Math.min(hi,o.position[k]));
        if(value!==o.position[k]){ok=false;if(move&&!o.locked)o.position[k]=value}
      }
    }
    return ok;
  };
  for(let i=0;i<=d.objects.length;i++){
    signal?.throwIfAborted();
    let done=true;
    for(const e of order)if(e.strength==='hard'&&!relation(e,lookup.get(e.from),lookup.get(e.to),true))done=false;
    for(const r of d.regions)if(r.strength==='hard'&&!fit(r,true))done=false;
    if(done)break;
  }
  if(joint&&options.scope){
    check(Array.isArray(options.scope),'optimization scope');
    for(const [i,o] of d.objects.entries())if(!options.scope.includes(o.id)&&
      (JSON.stringify(o.position)!==JSON.stringify(input.objects[i].position)||o.lift!==input.objects[i].lift))
      throw Error('Hard projection outside optimization scope '+o.id);
  }
  const holds=e=>relation(e,lookup.get(e.from),lookup.get(e.to),false)===true;
  const cost=()=>order.reduce((v,e)=>v+(e.strength==='soft'&&!holds(e)?e.priority*e.confidence:0),0);
  const optimization=joint&&!failures.length&&order.every(e=>e.strength!=='hard'||holds(e))&&
    d.regions.every(r=>r.strength!=='hard'||fit(r,false))?
    optimizeLayout(d,{...options,signal,relation,span,fit}):null;
  // Old observational guesses remain advisory. Optimization is opt-in.
  for(const e of order)if(!joint&&!failures.length&&e.strength==='soft'&&e.optimize===true&&!holds(e)){
    signal?.throwIfAborted();
    const pair=[lookup.get(e.from),lookup.get(e.to)],before=structuredClone(pair),old=cost();
    relation(e,...pair,true);
    if(cost()>=old||order.some(r=>r.strength==='hard'&&!holds(r))||d.regions.some(r=>r.strength==='hard'&&!fit(r,false))){
      for(const [i,o] of pair.entries()){delete o.lift;Object.assign(o,before[i])}
    }
  }
  for(const e of order){
    const value=relation(e,lookup.get(e.from),lookup.get(e.to),false);
    if(value!==true)record(e,[e.from,e.relation,e.to,value===null?'unverified':'conflict'].join(' '));
  }
  for(const r of d.regions)if(!fit(r,false))record(r,'outside '+r.id);
  for(const c of d.constraints){
    const o=lookup.get(c.target);
    const count=d.objects.filter(n=>n.kind===c.target||n.subtype===c.target).length;
    if(c.kind==='count'&&count!==c.value||c.kind==='exclude'&&count||c.kind==='height'&&o.scale[1]>c.value||
       c.kind==='static'&&o.motion!==null)record(c,c.kind+' '+c.target);
  }
  for(const o of d.objects)if(o.motion)warnings.push(o.id+' static preview only');
  if(failures.length&&!conflicts.length)for(const reason of failures){
    const index=d.relations.findIndex(e=>reason.startsWith([e.from,e.relation,e.to].join(' ')));
    conflicts.push({reason,edges:index<0?[]:[index],suggestion:index<0?{review:reason}:{index,change:{strength:'soft'}}});
  }
  return {doc:d,failures,warnings,conflicts,softPenalty:cost(),...(optimization?{optimization}:{})};
}
export function compileSemantic(input){
  const {doc,failures,warnings}=solve(input);
  check(!failures.length,failures.join(' / '));
  const g=graph(doc);
  g.edges=g.edges.filter(e=>doc.relations.some(r=>r.strength==='hard'&&r.from===e.from&&r.to===e.to&&r.relation===e.relation));
  const paths=doc.relations.filter(e=>['connects','crosses'].includes(e.relation)&&e.strength==='hard')
    .map(({from,to,gap})=>({from,to,width:gap||10}));
  const galleries=doc.regions.filter(r=>r.strength==='hard'&&['upper-gallery','lower-gallery'].includes(r.kind))
    .map(r=>({id:r.id,x0:r.min[0],x1:r.max[0],z0:r.min[2],z1:r.max[2],layer:r.kind==='upper-gallery'?0:1}));
  const project=compileScene(g,{rules:{...(paths.length?{paths}:{}),...(galleries.length?{galleries}:{})}});
  for(const [i,o] of doc.objects.entries())if(o.lift)project.rules.plan[i].lift=o.lift;
  project.name='Toposemantics · '+doc.sources[0].file.slice(0,64);
  project.sources=[{kind:'semantic',graph:doc}];
  return {project:readProject(project),warnings};
}
export function brief(text,seed=8131){
  check(typeof text==='string'&&text.length<=6000,'brief');
  const numbers=['one','two','three','four','five','six'];
  const noHall=/(?:禁止|不要|不建|没有|不允许)\s*(?:建造|建)?(?:高塔|塔楼|塔|楼房|房屋|大厅)|\b(?:no|without|do not build)\s+(?:any\s+)?(?:towers?|houses?|halls?)\b/gi;
  const exclude=noHall.test(text);
  // Mask the negative phrase only. An independent positive demand remains a conflict.
  const norm=text.replace(noHall,' ').replace(/\b(one|two|three|four|five|six)\s+(?=towers?|houses?|halls?)/gi,
    (_,n)=>(numbers.indexOf(n.toLowerCase())+1)+' ').replace(/两座/g,'二座').replace(/([一二三四五六])座/g,(_,n)=>('一二三四五六'.indexOf(n)+1)+'座');
  const g=addBrief(scene(seed),norm);
  if(g.nodes[0].evidence==='fallback marker')throw Error('Unknown brief');
  const d=migrate(g),houses=d.objects.filter(n=>n.kind==='hall');
  d.sources[0].text=text;
  if(/双层支洞|two.level branch caves/i.test(text)){
    // Urban terrain shifts the cave entrance 651 m outside gallery reach.
    d.theme='snowmelt';
    for(const [i,level] of ['upper','lower'].entries())
    d.regions.push({id:'spur-'+i,kind:level+'-gallery',strength:'hard',members:[],
      min:[-440-i*70,-140,164-i*260],max:[-120,70,236-i*260]});
  }
  if(/冷杉林|dense forest|密林/i.test(text))d.intent.forest=.96;
  if(/峭壁|steep cliffs/i.test(text))d.intent.relief=1.38;
  const count=/(\d+)\s*(?:座|栋|towers?|houses?|halls?)/i.exec(norm);
  if(count)d.constraints.push({kind:'count',target:'hall',value:+count[1],strength:'hard'});
  if(exclude)d.constraints.push({kind:'exclude',target:'hall',value:0,strength:'hard'});
  const h=/(?:限高|height limit)\s*(\d+)/i.exec(text);
  if(h)for(const house of houses)d.constraints.push({kind:'height',target:house.id,value:+h[1],strength:'hard'});
  if(/连接|道路|connect|footpath/i.test(text))for(let i=1;i<houses.length;i++)
    d.relations.push({from:houses[i-1].id,to:houses[i].id,relation:'connects',strength:'hard',source:0,priority:75,gap:10,confidence:.86});
  // Match ordered phrases within the same line without backtracking.
  const lines=text.toLowerCase().split(/[\r\n\u2028\u2029]/);
  const ordered=(first,last)=>lines.some(line=>{
    const i=line.indexOf(first);
    return i>=0&&line.includes(last,i+first.length);
  });
  if(houses.length&&(text.includes('园区内')||ordered('within','district'))){
    const west=houses[0].position[0]<110;
    d.regions.push({id:'district',kind:'outdoor-settlement',min:[west?-360:320,-50,-380],
      max:[west?-100:600,180,330],members:houses.map(o=>o.id),strength:'hard'});
  }
  if(ordered('既在西','又在东')||/both west and east/i.test(text)){
    const e=d.relations.find(e=>e.relation==='west');
    check(e,'missing reference');
    d.relations.push({...e,relation:'east'});
  }
  return validateSemantic(d);
}
