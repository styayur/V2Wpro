import {geometryRules} from './project.js';
import {inspectScene,cavePath} from './survey.js';
import {validateSemantic,compileSemantic,solve} from './semantic.js';
import {stage,network} from '../stream/index.js';

export function revise(doc,id,changes){
  const next=structuredClone(validateSemantic(doc));
  const object=next.objects.find(o=>o.id===id);
  if(!object||Object.keys(changes).some(k=>!['position','scale','yaw','locked','unknown','material','subtype'].includes(k)))
    throw Error('Unknown edit');
  Object.assign(object,structuredClone(changes));
  return validateSemantic(next);
}

export function verifySemantic(project){
  return verify(project);
}

// Own the buffers privately. Callers cannot inject meshes or mutate them
// through the returned reports. Bound both typed storage and metadata.
export function createVerifier({bytes=32*1024*1024}={}){
  if(!Number.isSafeInteger(bytes)||bytes<0||bytes>256*1024*1024)throw RangeError('cache bytes');
  const entries=new Map();
  let resident=0,hits=0,builds=0;
  function packet(key,build){
    let item=entries.get(key);
    if(item){
      hits++;
      entries.delete(key);entries.set(key,item);
      return item.p;
    }
    builds++;
    const p=build();
    const cost=Object.values(p).reduce((size,v)=>size+(ArrayBuffer.isView(v)?v.byteLength:0),key.length*2);
    if(cost>bytes)return p;
    while(entries.size>=96||resident+cost>bytes){
      const first=entries.keys().next().value;
      resident-=entries.get(first).cost;
      entries.delete(first);
    }
    entries.set(key,{p,cost});resident+=cost;
    return p;
  }
  return Object.freeze({
    verify:project=>verify(project,packet),
    stats:()=>({resident,entries:entries.size,hits,builds}),
    clear(){entries.clear();resident=hits=builds=0}
  });
}

function verify(project,cache){
  const doc=validateSemantic(project.sources.find(s=>s.kind==='semantic').graph);
  // A project may have been imported or edited at the rule level.
  // Never certify a stale plan against newer evidence.
  const compiled=compileSemantic(doc).project;
  const expected=geometryRules(compiled.rules),actual=geometryRules(project.rules);
  if(project.seed!==doc.seed||project.theme!==doc.theme||
    Object.keys(actual).length!==Object.keys(expected).length||Object.keys(expected).some(
      k=>!Object.hasOwn(actual,k)||JSON.stringify(expected[k])!==JSON.stringify(actual[k])))
    throw Error('Semantic geometry mismatch');
  const {report:base,geometry}=inspectScene({...project,sources:[{kind:'scene',graph:{edges:doc.relations}}]},cache);
  const {tile,model,path,distance}=geometry;
  const bindings=[],links=[],failures=[...base.failures],warnings=[];
  for(const n of project.rules.plan){
    const packet=tile(Math.floor(n.x/220),Math.floor(n.z/220));
    const span=packet.spans.find(s=>s.id.endsWith('.anchor.'+n.id));
    const trace=packet.trace.find(s=>s.id===n.id);
    const record={id:n.id,surface:span?.id??trace?.id??null,vertices:span?span.end-span.first:0};
    if(span&&record.vertices){
      let bottom=Infinity,minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,top=-Infinity;
      for(let k=3*span.first;k<3*span.end;k+=3){
        const x=packet.positions[k]+packet.x*220,z=packet.positions[k+2]+packet.z*220;
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
        bottom=Math.min(bottom,packet.positions[k+1]);top=Math.max(top,packet.positions[k+1]);
      }
      Object.assign(record,{minX,maxX,minZ,maxZ,bottom,top});
    }
    if(trace&&n.kind==='bend'){
      Object.assign(record,{minX:trace.x,maxX:trace.x,minZ:trace.z,maxZ:trace.z,top:trace.y,bottom:trace.y});
    }
    bindings.push(record);
    for(const c of doc.constraints.filter(c=>c.kind==='clearance'&&c.target===n.id)){
      const y=(record.top??stage(n.z))+12;
      record.clearance=distance(n.x,y,n.z,Math.min(40,c.value+1));
      if(c.value>40||record.clearance<c.value)(c.strength==='hard'?failures:warnings).push('clearance '+n.id);
    }
  }
  for(const e of doc.relations){
    const a=bindings.find(o=>o.id===e.from),b=bindings.find(o=>o.id===e.to);
    if(e.strength!=='hard')continue;
    if(a.minX===undefined||b.minX===undefined){failures.push('missing mesh '+e.from+' '+e.to);continue}
    const x=(a.minX+a.maxX-b.minX-b.maxX)/2,z=(a.minZ+a.maxZ-b.minZ-b.maxZ)/2;
    const w=(a.maxX-a.minX+b.maxX-b.minX)/2,h=(a.maxZ-a.minZ+b.maxZ-b.minZ)/2;
    const dx=Math.abs(x)-w,dz=Math.abs(z)-h,dist=Math.hypot(x,z);
    const eps=.002;
    const pass={west:x<0&&(!e.gap||dx>=e.gap-eps),east:x>0&&(!e.gap||dx>=e.gap-eps),
      north:z<0&&(!e.gap||dz>=e.gap-eps),south:z>0&&(!e.gap||dz>=e.gap-eps),
      distance:dist>=e.gap-eps&&dist<=(e.maxGap??e.gap)+eps,
      above:a.bottom>=b.top+e.gap-eps,below:b.bottom>=a.top+e.gap-eps,
      separate:Math.max(dx,dz)>=e.gap-eps,overlaps:Math.max(dx,dz)<0,
      contains:a.minX+e.gap<=b.minX+eps&&a.maxX-e.gap>=b.maxX-eps&&a.minZ+e.gap<=b.minZ+eps&&a.maxZ-e.gap>=b.maxZ-eps,
      adjacent:Math.min(dx,dz)<=0&&Math.max(dx,dz)<=e.gap+eps,
      flows:z<0&&a.top>=b.top-eps,route:z>0}[e.relation];
    if(pass===false)failures.push('mesh relation '+e.from+' '+e.relation+' '+e.to);
  }
  for(const region of doc.regions)for(const id of region.members){
    const b=bindings.find(o=>o.id===id);
    if(b.minX===undefined||b.minX<region.min[0]-.002||b.maxX>region.max[0]+.002||
      b.minZ<region.min[2]-.002||b.maxZ>region.max[2]+.002)
      (region.strength==='hard'?failures:warnings).push('mesh outside '+region.id+' '+id);
  }
  for(const edge of project.rules.paths??[]){
    const [a,b]=[edge.from,edge.to].map(k=>project.rules.plan.find(o=>o.id===k));
    const length=Math.hypot(a.x-b.x,a.z-b.z),count=Math.ceil(length/8);
    const point=t=>[a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t];
    let pieces=0,joints=0,last,overWater=false;
    const crossing=doc.relations.some(r=>r.from===a.id&&r.to===b.id&&r.relation==='crosses'&&r.strength==='hard');
    for(let i=1;i<=count;i++){
      const [x,z]=point((i-.5)/count);
      const p=tile(Math.floor(x/220),Math.floor(z/220));
      const part=p.spans.find(s=>s.id.endsWith('.link.'+a.id+'.'+b.id+'.'+i)&&s.end>s.first);
      if(!part)continue;
      const points=[];
      for(let k=part.first*3;k<part.end*3;k+=3){
        const q=[p.positions[k]+p.x*220,p.positions[k+1],p.positions[k+2]+p.z*220];
        if(!points.some(r=>Math.hypot(...r.map((v,j)=>v-q[j]))<.001))points.push(q);
      }
      if(points.length!==8)continue;
      if(last&&points.filter(q=>last.some(r=>Math.hypot(...r.map((v,j)=>v-q[j]))<.001)).length===4)joints++;
      const water=model.sample(x,z).flow;
      if(water.main<0&&Math.min(...points.map(q=>q[1]))>water.level)overWater=true;
      last=points;pieces++;
    }
    if(crossing&&(!overWater||model.sample(a.x,a.z).flow.shore<=0||model.sample(b.x,b.z).flow.shore<=0||
      (a.x-model.sample(a.x,a.z).flow.axis)*(b.x-model.sample(b.x,b.z).flow.axis)>=0))failures.push('bridge must span dry banks '+a.id);
    if(pieces!==count||joints!==count-1)failures.push('missing connector '+a.id);
    // A separate flyover of the deck, above the two endpoint roofs.
    const y=Math.max(...[a,b].map(n=>Math.max(model.sample(n.x,n.z).h,stage(n.z))+n.h+(n.lift??0)))+25;
    const flight=path([[a.x,y,a.z],[b.x,y,b.z]]);
    if(!flight.clear)failures.push('blocked flyover '+a.id);
    links.push({...edge,pieces,count,joints,overWater,flight,y});
  }
  const galleries=[];
  for(const {id,layer,x0,z0,z1} of project.rules.galleries??[]){
    const z=(z0+z1)/2,y=model.level(z,layer)+18;
    const main=model.cave(-194,z),x=layer?main.b:main.a;
    const corridor=path([[x,y,z],[x0+25,y,z]]);
    // Intersecting the end wall is an independent positive control.
    const wall=path([[x0+25,y,z],[x0-25,y,z]]);
    if(!corridor.clear||wall.clear)failures.push('gallery '+id);
    galleries.push({id,layer,corridor,wall,entrance:[x,y,z],end:[x0+25,y,z],blockedToward:[x0-25,y,z]});
  }
  const score=Math.round((base.score-20*warnings.length-100*(failures.length-base.failures.length))*1000)/1000;
  const passage=cavePath(model);
  const navigation={version:'v2w-navigation/1',units:'m',radius:3.2,
    nodes:bindings.map(b=>({id:b.id,type:doc.objects.find(o=>o.id===b.id).kind,
      position:[(b.minX+b.maxX)/2,b.top,(b.minZ+b.maxZ)/2]})),
    edges:links.map(({from,to,y,flight,overWater})=>({from,to,mode:'flyover',y,overWater,...flight})),
    hydrology:network(project.theme,project.seed,geometryRules(project.rules)),
    underground:galleries,mainCave:{...base.cave,entrance:passage[0],exit:passage.at(-1),points:passage},
    barriers:doc.relations.filter(e=>e.strength==='hard'&&e.relation==='disconnected')
      .map(e=>({from:e.from,to:e.to,scope:'deck'})),
    moving:doc.objects.filter(o=>o.motion).map(o=>({id:o.id,motion:o.motion,collision:'NOT_VERIFIED'})),
    adhesion:'NOT_VERIFIED',walkability:'NOT_VERIFIED'};
  const entities=doc.objects.map(o=>({
    id:o.id,origin:o.origin??'unknown',regions:doc.regions.filter(r=>r.members.includes(o.id)).map(r=>r.id),
    relations:doc.relations.flatMap((e,i)=>e.from===o.id||e.to===o.id?[i]:[]),
    constraints:doc.constraints.flatMap((c,i)=>[o.id,o.kind,o.subtype].includes(c.target)?[i]:[]),
    floorOffset:o.lift??0,solved:true,bound:base.anchors.some(a=>a.id===o.id&&a.actual),
    worldAccepted:failures.length===0}));
  return {...base,score,bindings,links,galleries,navigation,entities,failures,warnings};
}

// Repair only unlocked design coordinates after a failed candidate. Keep
// all other rules fixed, including the seed and constraints.
export function* semanticCandidates(input,budget=4,{joint=false}={}){
  if(!Number.isInteger(budget)||budget<1||budget>8)throw Error('Budget must be 1..8');
  for(let i=0;i<budget;i++){
    const doc=structuredClone(input);
    const row={index:i,doc,failures:[]};
    try{
      validateSemantic(doc);
      const dz=[0,-100,100,-52,52,-160,160,-220][i];
      for(const n of doc.objects)if(!n.locked&&n.kind==='hall')n.position[2]+=dz;
      if(joint&&doc.relations.some(e=>e.strength==='soft')){
        const proposal=solve(doc,{joint:true});
        row.optimization=proposal.optimization;
        if(proposal.optimization?.best.penalty<proposal.optimization?.initial.penalty){
          try{
            const candidate=compileSemantic(proposal.doc);
            const checked=verifySemantic(candidate.project);
            row.rejectedGeometry=checked.failures;
            if(!checked.failures.length)Object.assign(doc,proposal.doc);
          }catch(error){row.rejectedGeometry=[error.message]}
        }
      }
      const {project,warnings}=compileSemantic(doc);
      Object.assign(row,{project,warnings});
      const metrics=verifySemantic(project);
      row.metrics=metrics;row.failures=metrics.failures;
      row.score=metrics.score-2*warnings.length-Math.abs(dz)*.01-(joint?solve(doc).softPenalty:0);
    }catch(e){row.failures.push(e.message)}
    yield row;
  }
}

export function searchSemantic(input,budget=4,options={}){
  const history=Array.from(semanticCandidates(input,budget,options));
  let best=null;
  for(const row of history)if(!row.failures.length&&(!best||row.score>best.score))best=row;
  return {version:'v2w-study/1',budget,history,best};
}
