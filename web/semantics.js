import {local as t} from './locale.js';
import {el,box,button,field,save} from './popover.js';
import {brief,migrate,validateSemantic,solve,compileSemantic} from '../src/semantic.js';
import {verifySemantic} from '../src/semantic-study.js';
import {inspectFrame,structure,photograph,film} from '../src/observations.js';
import {fuse} from '../src/fusion.js';
import {input} from './spatial.js';

export function semanticEditor(source,start,selected){
  let d=structuredClone(validateSemantic(source));
  const panel=box(),map=el('canvas','',{width:620,height:300,className:'graph-map',id:'semantic-plan'});
  const ctx=map.getContext('2d');
  const objects=el('select','',{id:'semantic-object'}),edges=el('select','',{id:'semantic-edge'});
  const form=box(),facts=el('small'),status=el('p','',{role:'status',id:'semantic-status'});
  const raw=el('textarea','',{rows:10,spellcheck:false,id:'semantic-json'});
  const details=el('details');
  details.append(el('summary',t('Edit constraints and evidence','修订约束与证据')),raw,
    button(t('Read changes','读取修改'),()=>{d=structuredClone(validateSemantic(JSON.parse(raw.value)));refresh()},'semantic-read'));
  const mark=()=>{raw.value=JSON.stringify(d,null,2)};
  const draw=()=>{
    const node=d.objects[objects.selectedIndex],edge=d.relations[edges.selectedIndex];
    const index=new Map(d.objects.map(o=>[o.id,o]));
    const xs=d.objects.map(o=>o.position[0]),zs=d.objects.map(o=>o.position[2]);
    for(const r of d.regions){xs.push(r.min[0],r.max[0]);zs.push(r.min[2],r.max[2])}
    const cx=(Math.max(...xs)+Math.min(...xs))/2,cz=(Math.max(...zs)+Math.min(...zs))/2;
    const k=Math.min(1.6,500/(Math.max(...xs)-Math.min(...xs)||1),220/(Math.max(...zs)-Math.min(...zs)||1));
    const X=o=>310+(o.position[0]-cx)*k,Z=o=>150+(o.position[2]-cz)*k;
    ctx.fillStyle='#edf3ef';ctx.fillRect(0,0,620,300);
    ctx.font='16px sans-serif';ctx.fillStyle='#325753';ctx.fillText('↑ N',16,28);
    for(const r of d.regions){
      const x=310+(r.min[0]-cx)*k,z=150+(r.min[2]-cz)*k;
      ctx.fillStyle=r.kind.endsWith('gallery')?'#d3c6db':'#cfdfdd';
      ctx.fillRect(x,z,(r.max[0]-r.min[0])*k,(r.max[2]-r.min[2])*k);
      ctx.fillStyle='#344c56';ctx.fillText(r.id,x,z-4);
    }
    for(const e of d.relations){
      const a=index.get(e.from),b=index.get(e.to);
      ctx.strokeStyle=e===edge?'#b55132':'#74a6a1';ctx.lineWidth=e===edge?3:1;
      ctx.setLineDash(e.strength==='soft'?[4,5]:[]);
      ctx.beginPath();ctx.moveTo(X(a),Z(a));ctx.lineTo(X(b),Z(b));ctx.stroke();
    }
    for(const o of d.objects){
      const w=Math.max(10,o.scale[0]*k),h=Math.max(10,o.scale[2]*k);
      ctx.fillStyle=o===node?'#bf552e':o.kind==='bend'?'#4191ac':'#466555';
      ctx.fillRect(X(o)-w/2,Z(o)-h/2,w,h);ctx.fillStyle='#233e3b';ctx.fillText(o.id,X(o)+w/2+4,Z(o));
    }
    facts.textContent=[d.sources[node.source].file,node.evidence,t('Confidence ','置信度 ')+Math.round(100*node.confidence)+'%',
      t('Unknown ','未知 ')+node.unknown.join(' / '),...(node.support??[]).map(s=>d.sources[s.source].file+' · '+s.origin+' · '+s.evidence)].join(' · ');
    form.replaceChildren();
    for(const [label,arr,i,key] of [[t('East · m','东 · 米'),node.position,0,'x'],[t('South · m','南 · 米'),node.position,2,'z'],
      [t('Width · m','宽 · 米'),node.scale,0,'w'],[t('Height · m','高 · 米'),node.scale,1,'h']]){
      const control=el('input','',{type:'number',step:.1,value:arr[i],id:'semantic-'+key});
      control.onchange=()=>{if(Number.isFinite(control.valueAsNumber)){arr[i]=control.valueAsNumber;mark();draw()}};
      form.append(field(label,control));
    }
    const fixed=el('input','',{type:'checkbox',checked:node.locked});
    fixed.onchange=()=>{node.locked=fixed.checked;mark();draw()};
    form.append(field(t('Lock position','锁定位置'),fixed));
    if(edge){
      const rel=el('select','',{id:'semantic-relation'});
      for(const op of new Set([edge.relation,'west','east','north','south','adjacent','contains','separate','connects','distance','above','below','crosses','disconnected']))
        rel.add(new Option(op,op,false,op===edge.relation));
      rel.onchange=()=>{edge.relation=rel.value;edge.strength='hard';mark();refresh()};
      const gap=el('input','',{type:'number',min:0,max:600,step:.1,value:edge.gap,id:'semantic-gap'});
      gap.onchange=()=>{if(Number.isFinite(gap.valueAsNumber)){edge.gap=gap.valueAsNumber;mark();draw()}};
      form.append(field(t('Gap or deck width · m','间距或桥宽 · 米'),gap));
      form.append(field(edge.from+' → '+edge.to,rel));
    }
    try{
      const result=solve(d);
      status.textContent=[...result.failures,...result.warnings].slice(0,3).join(' · ')||
        t('Plan ready for geometry checks','布局可进入几何验证');
    }catch(e){status.textContent=e.message}
  };
  function refresh(){
    const key=objects.value||selected,i=edges.selectedIndex;
    objects.replaceChildren();edges.replaceChildren();
    for(const n of d.objects)objects.add(new Option(n.id+' · '+n.subtype,n.id,false,key===n.id));
    for(const [j,e] of d.relations.entries())edges.add(new Option([e.from,e.relation,e.to].join(' '),String(j),false,i===j));
    edges.disabled=!d.relations.length;
    mark();draw();
  }
  objects.onchange=edges.onchange=draw;
  panel.append(el('strong','Toposemantics α · '+d.sources[0].file));
  const preview=d.sources[0].preview;
  if(typeof preview==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,14000}$/.test(preview))
    panel.append(el('img','',{src:preview,alt:t('Source sample','素材采样'),className:'graph-map'}));
  panel.append(map,field(t('Object','对象'),objects),facts,field(t('Relations','空间关系'),edges),form,status,details,
    button(t('Check and generate','验证并生成'),async()=>{
      status.textContent=t('Checking triangles…','正在检查三角网格…');
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      try{
        const {project}=compileSemantic(d),metrics=verifySemantic(project);
        if(metrics.failures.length)throw Error(metrics.failures.join(' · '));
        await start(project);
      }catch(e){status.textContent=e.message}
    },'semantic-compile','primary'),
    button(t('Export plan','导出语义图'),()=>save('semantic.json',JSON.stringify(validateSemantic(d),null,2)),'semantic-export'));
  refresh();return panel;
}

export function semanticAction(files,text,result,status,start){
  let controller;
  const run=button(t('Spatial relationships · Alpha','空间语义 · Alpha'),async()=>{
    if(controller){controller.abort();return}
    controller=new AbortController();
    const {signal}=controller;
    run.disabled=true;
    const cancel=button(t('Cancel','取消'),()=>controller?.abort(),'semantic-cancel');
    run.after(cancel);
    result.replaceChildren();status.textContent=t('Reading local evidence…','正在读取本机素材…');
    try{
      const batch=Array.from(files.files),notes=text.value.trim(),parts=[];
      if(batch.length+Number(!!notes)>6||batch.reduce((n,f)=>n+f.size,0)>96000000)throw Error('6 · 96 MB');
      for(const f of batch){
        signal.throwIfAborted();
        let doc;
        if(f.size>64000000)throw Error('64 MB');
        const bytes=await f.arrayBuffer();
        const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        const info={file:f.name,sha256,bytes:f.size};
        if(/\.json$/i.test(f.name)){
          if(f.size>250000)throw Error('250 kB');
          doc=migrate(JSON.parse(await f.text()));
        }else if(/\.glb$/i.test(f.name))doc=structure(new Uint8Array(bytes),info,8131);
        else if(/\.txt$/i.test(f.name)){doc=brief(await f.text());Object.assign(doc.sources[0],info)}
        else{
          const observations=await input(f,info,bytes,inspectFrame,signal);
          doc=Array.isArray(observations)?film(observations,info,8131):photograph(observations,info,8131);
        }
        parts.push(doc);
      }
      signal.throwIfAborted();
      if(notes)parts.push(brief(notes,parts[0]?.seed));
      const doc=fuse(parts);
      status.textContent='';
      result.append(semanticEditor(doc,start));result.scrollIntoView({block:'nearest'});
    }catch(e){status.textContent=e.message}
    finally{controller=null;run.disabled=false;cancel.remove()}
  },'semantic-analyze');
  return run;
}
