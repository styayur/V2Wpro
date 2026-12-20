import {assess,inspector} from './survey.js';
import {validateSemantic,compileSemantic} from './semantic.js';
import {stage} from '../stream/index.js';

export function revise(doc,id,changes){
  const next=structuredClone(validateSemantic(doc));
  const object=next.objects.find(o=>o.id===id);
  if(!object||Object.keys(changes).some(k=>!['position','scale','yaw','locked','unknown','material','subtype'].includes(k)))
    throw Error('Unknown edit');
  Object.assign(object,structuredClone(changes));
  return validateSemantic(next);
}

export function verifySemantic(project){
  const doc=validateSemantic(project.sources.find(s=>s.kind==='semantic').graph);
  const base=assess({...project,sources:[{kind:'scene',graph:{edges:doc.relations}}]});
  const {tile,model,path,distance}=inspector(project);
  const bindings=[],links=[],failures=[...base.failures],warnings=[];
  for(const n of project.rules.plan){
    const packet=tile(Math.floor(n.x/220),Math.floor(n.z/220));
    const span=packet.spans.find(s=>s.id.endsWith('.anchor.'+n.id));
    const trace=packet.trace.find(s=>s.id===n.id);
    const record={id:n.id,surface:span?.id??trace?.id??null,vertices:span?span.end-span.first:0};
    if(span&&record.vertices){
      let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,top=-Infinity;
      for(let k=3*span.first;k<3*span.end;k+=3){
        const x=packet.positions[k]+packet.x*220,z=packet.positions[k+2]+packet.z*220;
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
        top=Math.max(top,packet.positions[k+1]);
      }
      Object.assign(record,{minX,maxX,minZ,maxZ,top});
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
    if(e.strength!=='hard'||a.minX===undefined||b.minX===undefined)continue;
    const x=(a.minX+a.maxX-b.minX-b.maxX)/2,z=(a.minZ+a.maxZ-b.minZ-b.maxZ)/2;
    const pass={west:x<0,east:x>0,north:z<0,south:z>0}[e.relation];
    if(pass===false)failures.push('mesh direction '+e.from+' '+e.relation+' '+e.to);
  }
  for(const edge of project.rules.paths??[]){
    const [a,b]=[edge.from,edge.to].map(k=>project.rules.plan.find(o=>o.id===k));
    const length=Math.hypot(a.x-b.x,a.z-b.z),count=Math.ceil(length/8);
    const point=t=>[a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t];
    let pieces=0;
    for(let i=1;i<=count;i++){
      const [x,z]=point((i-.5)/count);
      const p=tile(Math.floor(x/220),Math.floor(z/220));
      if(p.spans.some(s=>s.id.endsWith('.link.'+a.id+'.'+b.id+'.'+i)&&s.end>s.first))pieces++;
    }
    if(pieces!==count)failures.push('missing connector '+a.id);
    // A separate flyover of the deck, above the two endpoint roofs.
    const y=Math.max(...[a,b].map(n=>Math.max(model.sample(n.x,n.z).h,stage(n.z))+n.h))+25;
    const flight=path([[a.x,y,a.z],[b.x,y,b.z]]);
    if(!flight.clear)failures.push('blocked flyover '+a.id);
    links.push({...edge,pieces,count,flight});
  }
  const galleries=[];
  for(const {id,layer,x0,z0,z1} of project.rules.galleries??[]){
    const z=(z0+z1)/2,y=model.level(z,layer)+18;
    const main=model.cave(-194,z),x=layer?main.b:main.a;
    const corridor=path([[x,y,z],[x0+25,y,z]]);
    // Intersecting the end wall is an independent positive control.
    const wall=path([[x0+25,y,z],[x0-25,y,z]]);
    if(!corridor.clear||wall.clear)failures.push('gallery '+id);
    galleries.push({id,corridor,wall});
  }
  const score=Math.round((base.score-20*warnings.length-100*(failures.length-base.failures.length))*1000)/1000;
  return {...base,score,bindings,links,galleries,failures,warnings};
}

// Repair only unlocked design coordinates after a failed candidate. Keep
// all other rules fixed, including the seed and constraints.
export function searchSemantic(input,budget=4){
  if(!Number.isInteger(budget)||budget<1||budget>8)throw Error('Budget must be 1..8');
  const history=[];
  let best=null;
  for(let i=0;i<budget;i++){
    const doc=structuredClone(input);
    const row={index:i,doc,failures:[]};
    try{
      validateSemantic(doc);
      const dz=[0,-100,100,-52,52,-160,160,-220][i];
      for(const n of doc.objects)if(!n.locked&&n.kind==='hall')n.position[2]+=dz;
      const {project,warnings}=compileSemantic(doc);
      Object.assign(row,{project,warnings});
      const metrics=verifySemantic(project);
      row.metrics=metrics;row.failures=metrics.failures;
      row.score=metrics.score-2*warnings.length-Math.abs(dz)*.01;
      if(!row.failures.length&&(!best||row.score>best.score))best=row;
    }catch(e){row.failures.push(e.message)}
    history.push(row);
  }
  return {version:'v2w-study/1',budget,history,best};
}
