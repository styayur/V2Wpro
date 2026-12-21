import {migrate,validateSemantic} from './semantic.js';

const analyzers={image:'components/1',video:'block-motion/2',glb:'solid-bounds/1',text:'brief/1'};
const dist=(a,b)=>Math.hypot(...a.position.map((v,i)=>v-b.position[i]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const requireFit=(ok,why)=>{if(!ok)throw Error('Fusion · '+why)};

// Inputs share a design frame only. Never infer registration from capture order.
// Resolve text's generic river against an existing channel before adding entities.
export function fuse(inputs){
  requireFit(Array.isArray(inputs)&&inputs.length&&inputs.length<=6,'1–6 inputs');
  const parts=inputs.map(migrate).sort((a,b)=>Number(a.sources[0].kind==='text')-Number(b.sources[0].kind==='text'));
  const images=parts.flatMap(p=>p.sources.filter(s=>s.kind==='image'));
  // An image fingerprint can establish repeated evidence. Similar masks,
  // file names and capture order cannot establish a common camera frame.
  if(images.length>1&&parts.length>1)
    requireFit(images[0].sha256&&images.every(s=>s.sha256===images[0].sha256),'unregistered images');
  const d=parts[0];
  for(const [i,p] of parts.entries()){
    requireFit(d.seed===p.seed,'different seeds');
    const offset=i?d.sources.length:0;
    for(const s of p.sources)s.analyzer??=analyzers[s.kind]??'import/1';
    for(const o of p.objects){
      const s=p.sources[o.source];
      o.origin??=s.kind==='text'?'specified':'inferred';
      o.support??=[{source:o.source,evidence:o.evidence,confidence:o.confidence,origin:o.origin}];
      o.uncertainty??={scale:null,yaw:null};
      o.candidates??=[o.kind];
    }
    if(!i)continue;
    requireFit(offset+p.sources.length<=8,'source budget');
    d.sources.push(...p.sources);
    const ids=new Map(),pool=d.objects.slice(),used=new Set();
    const rivers=pool.filter(o=>o.kind==='bend');
    for(const n of p.objects){
      const s=p.sources[n.source];
      let match;
      const ref=n.kind==='bend'&&s.kind==='text'&&rivers.length;
      if(ref){
        const nearest=rivers.filter(r=>!used.has(r)).sort((a,b)=>Math.abs(a.position[2]-n.position[2])-Math.abs(b.position[2]-n.position[2]));
        requireFit(nearest.length,'ambiguous channel');
        match=nearest[0];
      }else{
        const nearby=pool.filter(o=>!used.has(o)&&o.kind===n.kind&&dist(o,n)<.01&&same(o.scale,n.scale)&&o.yaw===n.yaw);
        // Exact repeated evidence or an authored position, never proximity
        // between independent uncalibrated images.
        const candidates=nearby.filter(o=>o.evidence===n.evidence&&
          (s.sha256&&d.sources[o.source].sha256===s.sha256||s.kind==='text'&&d.sources[o.source].kind==='text'));
        requireFit(candidates.length<=1,'ambiguous identity '+n.id);
        match=candidates[0];
        if(n.kind==='bend'&&rivers.length&&!match)throw Error('Fusion · unregistered channels');
      }
      const support=n.support.map(r=>({...r,source:r.source+offset}));
      if(match){
        used.add(match);ids.set(n.id,match.id);
        match.support.push(...support);
        if(!ref)match.confidence=Math.max(match.confidence,n.confidence);
        if(n.locked){
          requireFit(same(n.position,match.position),'locked channel '+match.id);
          match.locked=true;
        }
      }else{
        let id=n.id,k=d.objects.length;
        while(d.objects.some(o=>o.id===id)||d.regions.some(r=>r.id===id))id='n'+(++k);
        ids.set(n.id,id);
        d.objects.push({...n,id,source:n.source+offset,support});
      }
    }
    for(const e of p.relations){
      const from=ids.get(e.from),to=ids.get(e.to),source=e.source+offset;
      const prior=d.relations.find(r=>r.from===from&&r.to===to&&r.relation===e.relation&&
        r.gap===e.gap&&r.maxGap===e.maxGap&&r.strength===e.strength);
      const evidence=(e.sources??[e.source]).map(k=>k+offset);
      if(prior){
        prior.sources=[...new Set([...(prior.sources??[prior.source]),...evidence])];
        prior.priority=Math.max(prior.priority,e.priority);
        prior.confidence=Math.max(prior.confidence,e.confidence);
      }else d.relations.push({...e,from,to,source,...(e.sources?{sources:evidence}:{})});
    }
    for(const c of p.constraints)d.constraints.push({...c,target:['count','exclude'].includes(c.kind)?c.target:ids.get(c.target)});
    for(const r of p.regions)d.regions.push({...r,id:'s'+offset+'_'+r.id,members:r.members.map(id=>ids.get(id))});
    d.shots.push(...p.shots.map(r=>({...r,source:offset+(r.source??0)})));
    d.measurements.push(...p.measurements.map(r=>({...r,source:offset+(r.source??0)})));
    for(const [k,v] of Object.entries(p.intent)){
      if(Object.hasOwn(d.intent,k)&&d.intent[k]!==v){
        requireFit(p.sources[0].kind==='text'&&d.sources[0].kind!=='text','conflicting '+k);
        d.measurements.push({override:k,previous:d.intent[k],source:offset});
      }
      d.intent[k]=v;
    }
  }
  for(const e of d.relations){
    const ends=d.objects.filter(o=>o.id===e.from||o.id===e.to);
    e.supportConfidence=Math.min(e.confidence,...ends.map(o=>o.confidence));
  }
  return validateSemantic(d);
}
