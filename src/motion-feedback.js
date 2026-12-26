import {compileSemantic,solve} from './semantic.js';
import {verifySemantic} from './semantic-study.js';
import {dirtyTiles} from './incremental.js';
import {inspector} from './survey.js';
import {boundDocument} from './morph.js';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const point=p=>Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<2000);
const norm=(p,q)=>Math.hypot(...p.map((v,i)=>v-q[i]));
const rounded=n=>Math.round(n*100)/100;
// Only fixed, straight, horizontal legs in design coordinates. The host
// supplies the scope and retains the authority to commit. A trace cannot
// change the route, grant rights, or remove constraints.
export function diagnoseLeg(input,trace,{scope=[],budget=4}={}){
  boundDocument(trace);
  const {from,to,hit,impacts}=trace;
  if(![from,to,hit].every(point)||from[1]!==to[1]||!Number.isSafeInteger(impacts)||impacts<1||
    norm(from,to)<5||norm(from,to)>400||norm(from,hit)+norm(hit,to)>norm(from,to)+.2||
    !Array.isArray(scope)||scope.length!==1||!Number.isInteger(budget)||budget<1||budget>6)throw Error('Invalid flight or budget');
  const base=compileSemantic(input).project,metrics=verifySemantic(base);
  const graph=base.sources[0].graph;
  if(metrics.failures.length||!same(input,graph))throw Error('Canonical graph required');
  const route=[from,to],radius=base.rules.radius;
  const original=inspector(base),before=original.path(route,radius,1);
  // A nearby ceiling is not evidence for a collision ahead. The browser
  // rejects a step at most one radius long. Check the forward swept volume
  // near the reported stop before using the longer leg for the correction.
  const nextPoint=hit.map((v,i)=>v+(to[i]-from[i])*radius/norm(from,to));
  if(before.clear||original.path([hit,nextPoint],radius,.25).clear||
     norm(before.tightest,hit)>50)throw Error('Uncorroborated hit');
  const [x,y,z]=hit;
  const halls=metrics.bindings.filter(b=>x>=b.minX-8&&x<=b.maxX+8&&z>=b.minZ-8&&z<=b.maxZ+8&&
    y>=b.bottom&&y<b.top+radius&&graph.objects.some(n=>n.kind==='hall'&&n.id===b.id));
  const galleries=metrics.navigation.underground.filter(g=>norm(g.end,hit)<38&&to[0]<hit[0]);
  const bends=graph.objects.filter(o=>o.kind==='bend'&&Math.abs(o.position[2]-z)<12&&
    Math.abs(o.position[0]-x)<85&&Math.abs(original.model.hydro(x,z).level-y)<22);
  const causes=[...halls,...galleries,...bends];
  if(causes.length!==1||causes[0].id!==scope[0])throw Error('Ambiguous or unauthorized contact');
  const id=scope[0],obj=graph.objects.find(o=>o.id===id);
  if(obj?.locked)throw Error('Locked geometry');
  const kind=obj?.kind??'gallery';
  const trials=[],valid=[];
  for(let i=1;i<=budget;i++){
    const next=structuredClone(graph),target=next.objects.find(o=>o.id===id);
    const region=next.regions.find(r=>r.id===id);
    let delta;
    if(kind==='hall'){
      const reduction=Math.max(1,Math.ceil(halls[0].top-y+radius+1));
      delta=-Math.ceil(reduction*(.75+i*.18));
      target.scale[1]+=delta;
    }else if(kind==='bend'){
      delta=Math.ceil((96-target.scale[0])*i/budget);
      target.scale[0]+=delta;
    }else{
      delta=-Math.ceil(Math.abs(to[0]-x)+12*i);
      region.min[0]+=delta;
    }
    const row={delta};
    trials.push(row);
    try{
      if(!delta)throw Error('No room to revise');
      const p=compileSemantic(next).project;
      if(!same(p.sources[0].graph,next))throw Error('Indirect edits');
      const checked=verifySemantic(p);
      if(checked.failures.length)throw Error(checked.failures.join(', '));
      const dirty=dirtyTiles(base,p);
      // Reserve four metres for human input latency at the finish.
      const end=to.map((v,j)=>v+4*(v-from[j])/norm(from,to));
      const after=inspector(p).path([from,end],radius,1);
      const softPenalty=solve(next).softPenalty;
      Object.assign(row,{after,softPenalty,localTiles:dirty?.size??null,
        relativeChange:rounded(Math.abs(delta)/(obj?obj.scale[kind==='hall'?1:0]:region.max[0]-region.min[0]-Math.abs(delta)))});
      if(after.clear&&after.margin>=.8&&softPenalty<=solve(graph).softPenalty)valid.push({row,next});
      else row.rejected='Clearance reserve or soft cost';
    }catch(e){row.rejected=e.message}
  }
  valid.sort((a,b)=>a.row.softPenalty-b.row.softPenalty||
    (a.row.localTiles??Infinity)-(b.row.localTiles??Infinity)||a.row.relativeChange-b.row.relativeChange||
    b.row.after.margin-a.row.after.margin);
  const best=valid[0];
  return structuredClone({version:'v2w-leg/1',input,trace,scope,budget,before,kind,id,trials,
    selected:best?trials.indexOf(best.row):null,doc:best?.next??null});
}
export function acceptLeg(current,record){
  boundDocument(record);
  if(!same(current,record.input)||!record.doc||!same(record,diagnoseLeg(current,record.trace,record)))
    throw Error('Stale, rejected or altered transaction');
  return compileSemantic(record.doc).project;
}
