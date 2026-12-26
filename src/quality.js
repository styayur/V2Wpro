// Independent observer. Never consults solver flags, warnings, search scores
// or the compiler's acceptance record. The caller supplies the frozen labels.
import {inspector} from './survey.js';
import {size} from '../stream/index.js';

export function quality(spec,doc,project){
  const graph=project?.sources.find(s=>s.kind==='semantic')?.graph??doc;
  const nodes=graph?.objects??[],links=graph?.relations??[];
  const object=id=>nodes.find(o=>o.id===id);
  const count=k=>nodes.filter(o=>o.kind===k).length;
  const matches=(k,e)=>{
    if(e.relation!==k)return false;
    const a=object(e.from),b=object(e.to);
    if(k==='west'||k==='east')return (a.position[0]-b.position[0])*(k==='west'?-1:1)>0;
    if(k==='north'||k==='south')return (a.position[2]-b.position[2])*(k==='north'?-1:1)>0;
    if(k==='connects'&&project)return !!project.rules.paths?.some(p=>p.from===e.from&&p.to===e.to);
    return true;
  };
  const labels=Object.entries(spec.expect??{}).map(([key,target])=>{
    const value=key==='channel'?count('bend')>1:key==='cuts'?(graph?.shots?.length??0)>1:
      key==='galleries'?(project?.rules.galleries??graph?.regions.filter(r=>r.kind.endsWith('-gallery'))??[]).length:
      key==='grove'&&typeof target==='boolean'?count(key)>0:['hall','grove','rock'].includes(key)?count(key):
      links.filter(e=>matches(key,e)).length;
    return {key,target,value,match:!!graph&&target===value};
  });
  const sources=nodes.every(n=>graph.sources[n.source]&&(!n.support||n.support.every(s=>graph.sources[s.source])));
  if(!project)return {labels,sources};
  const geo=inspector(project);
  const anchors=nodes.map(o=>{
    const [x,,z]=o.position,p=project.rules.plan.find(p=>p.id===o.id);
    if(!p||p.kind!==o.kind||Math.hypot(p.x-x,p.z-z)>.002)return {id:o.id,bound:false};
    const tile=geo.tile(Math.floor(p.x/size),Math.floor(p.z/size));
    if(o.kind==='bend'){
      const flow=geo.model.sample(x,z).flow;
      return {id:o.id,bound:tile.trace.some(t=>t.id===o.id)&&flow.main<0&&Math.abs(flow.axis-x)<.01};
    }
    const span=tile.spans.find(s=>s.id.endsWith('.anchor.'+o.id));
    if(!span||span.first===span.end)return {id:o.id,bound:false};
    const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v);
    for(let i=span.first*3;i<span.end*3;i+=3)for(let k=0;k<3;k++){
      const value=tile.positions[i+k]+(k===0?tile.x*size:k===2?tile.z*size:0);
      min[k]=Math.min(min[k],value);max[k]=Math.max(max[k],value);
    }
    return {id:o.id,min,max,bound:min[0]-p.w<=x&&max[0]+p.w>=x&&min[2]-p.d<=z&&max[2]+p.d>=z&&max[1]>min[1]};
  });
  const edges=links.filter(e=>e.strength==='hard').map(e=>{
    const [a,b]=[e.from,e.to].map(id=>anchors.find(n=>n.id===id));
    let pass=null;
    if(['east','west','south','north'].includes(e.relation))pass=matches(e.relation,e);
    if(e.relation==='above'&&a.min&&b.max)pass=a.min[1]>=b.max[1]+e.gap-.002;
    if(e.relation==='flows')pass=object(e.from).position[2]<object(e.to).position[2]&&a.bound&&b.bound;
    if(['connects','crosses'].includes(e.relation)){
      const [u,v]=[e.from,e.to].map(id=>project.rules.plan.find(p=>p.id===id));
      const n=Math.ceil(Math.hypot(u.x-v.x,u.z-v.z)/8);
      pass=n>0&&n<=512;
      for(let i=1;pass&&i<=n;i++){
        const f=(i-.5)/n,cell=k=>Math.floor((u[k]+f*(v[k]-u[k]))/size);
        const tile=geo.tile(cell('x'),cell('z'));
        pass=tile.spans.some(s=>s.id.endsWith('.link.'+e.from+'.'+e.to+'.'+i)&&s.end>s.first);
      }
    }
    return {from:e.from,to:e.to,relation:e.relation,pass};
  });
  return {labels,sources,anchors,edges};
}
