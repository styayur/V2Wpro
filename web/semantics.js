import {depthViews} from '../src/depth-views.js';
import {local as t} from './locale.js';
import {el,box,button,field,save} from './popover.js';
import {brief,migrate,validateSemantic,solve,compileSemantic} from '../src/semantic.js';
import {createVerifier,semanticCandidates} from '../src/semantic-study.js';
const {verify:verifySemantic}=createVerifier();
import {depthScene} from '../src/depth-scene.js';
import {inspectFrame,structure,photograph,film} from '../src/observations.js';
import {evidenceState} from '../src/evidence-state.js';
import {fuse} from '../src/fusion.js';
import {input} from './spatial.js';

const terms={'depth patch':'估计表面','metric scale':'实际比例','category':'类别',hall:'建筑',plaza:'平台',bend:'河曲',grove:'林地',rock:'岩体',waypoint:'航点',beacon:'标记',
  west:'在西侧',east:'在东侧',north:'在北侧',south:'在南侧',contains:'包含',separate:'分离',overlaps:'相交',
  adjacent:'邻接',above:'位于上方',below:'位于下方',crosses:'跨越河流',connects:'桥面连接',route:'航路',
  flows:'流向',bank:'河岸',distance:'距离',disconnected:'桥面不连通',inferred:'推断',procedural:'程序补全',
  specified:'指定',observed:'观测',unknown:'未知',depth:'深度',distanceUnknown:'距离',scale:'尺度',
  'flow direction':'流向',survey:'测绘',species:'物种',position:'位置',extent:'范围',function:'用途',
  occlusion:'遮挡',facade:'立面',river:'河流',vegetation:'植被','count and bank':'数量及河岸'};
const term=key=>Object.hasOwn(terms,key)?t(key,terms[key]):key;

export function semanticEditor(source,start,selected){
  let d=structuredClone(validateSemantic(source));
  const panel=box(),map=el('canvas','',{width:620,height:300,className:'graph-map',id:'semantic-plan'});
  const ctx=map.getContext('2d');
  map.setAttribute('aria-label',t('Site plan. Use the object selector below to edit.','平面图，可用下方对象列表进行编辑。'));
  const overlay=el('input','',{type:'checkbox',id:'semantic-lines',checked:true});
  overlay.onchange=()=>draw();
  const objects=el('select','',{id:'semantic-object'}),edges=el('select','',{id:'semantic-edge'});
  const form=box('semantic-fields'),facts=el('div','',{className:'source-facts'}),status=el('p','',{role:'status',id:'semantic-status'});
  const raw=el('textarea','',{rows:10,spellcheck:false,id:'semantic-json'});
  const details=el('details');
  details.append(el('summary',t('Edit constraints and evidence','修订约束与证据')),raw,
    button(t('Read changes','读取修改'),()=>{d=structuredClone(validateSemantic(JSON.parse(raw.value)));refresh()},'semantic-read'));
  const study=el('details','',{id:'semantic-options'});
  const choices=box('semantic-choices');
  const progress=el('p','',{role:'status'});
  let token=0;
  const invalidate=()=>{
    token++;compare.dataset.busy='false';choices.replaceChildren();progress.textContent='';
    compare.textContent=t('Evaluate layouts','比较布局');
  };
  const mark=()=>{invalidate();raw.value=JSON.stringify(d,null,2)};
  const compare=button(t('Evaluate layouts','比较布局'),async()=>{
    const running=compare.dataset.busy==='true';
    invalidate();
    compare.dataset.busy='false';
    if(running)return;
    const ticket=token,original=structuredClone(d);
    const candidates=semanticCandidates(original,3,{joint:true});
    const seen=new Set(),rows=[];
    compare.dataset.busy='true';
    compare.textContent=t('Stop','停止');
    try{
      for(let i=0;i<3;i++){
        progress.textContent=t('Checking mesh ','检查网格 ')+(i+1)+' / 3';
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        if(!panel.isConnected||ticket!==token)return;
        const row=candidates.next().value;
        const identity=JSON.stringify(row.doc);
        if(!seen.has(identity)){rows.push(row);seen.add(identity)}
      }
      const valid=rows.filter(x=>!x.failures.length).sort((a,b)=>b.score-a.score);
      progress.textContent=valid.length+' / '+rows.length+t(' distinct layouts passed',' 个不同布局通过验证');
      for(const row of rows){
        const label=t('Layout ','方案 ')+(row.index+1);
        if(row.failures.length){
          const reason=String(row.failures[0]).replace(/ arterial$/,t(' overlaps a main road',' 与干道重叠'));
          choices.append(el('p',label+' · '+reason));
          continue;
        }
        const score=row.score.toFixed(2);
        const heading=t('Preview ','预览')+label+' · '+score;
        const preview=button(heading,()=>{
          if(ticket!==token)return;
          restore=structuredClone(d);undo.disabled=false;
          undo.textContent=t('Undo preview','撤销预览');
          d=structuredClone(row.doc);
          refresh();study.open=false;
          status.textContent=label+t(' preview · Generate to apply',' 预览 · 验证并生成后应用');
          map.scrollIntoView({block:'nearest'});
        },'semantic-choice-'+row.index);
        choices.append(preview);
      }
    }finally{
      if(ticket===token){compare.dataset.busy='false';compare.textContent=t('Evaluate layouts','比较布局')}
    }
  },'semantic-compare');
  study.append(el('summary',t('Compare possible layouts','候选布局')),
    el('p',t('Three trials. Locked objects stay fixed. Check a preview before generating.',
      '尝试三种布局，保留锁定对象。先预览，再决定是否生成。')),compare,progress,choices);
  study.ontoggle=()=>{if(!study.open){invalidate();compare.dataset.busy='false'}};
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
    if(overlay.checked)for(const e of d.relations){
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
    const assessment=evidenceState(node);
    const labels={specified:t('Specified','已指定'),inferred:t('Inferred','推测'),unknown:t('Unknown · check the source','未知 · 请核对来源')};
    facts.replaceChildren(el('strong',labels[assessment.object]));
    for(const m of d.measurements)if(m.override)
      facts.append(el('small',t('Text overrides the source setting · ','文字覆盖了素材参数 · ')+m.override+' ('+m.previous+')'));
    for(const s of node.support??[node]){
      const line=el('small',[d.sources[s.source].file,term(s.origin??'unknown'),t('Heuristic ','启发式评分 ')+s.confidence.toFixed(2)].join(' · '));
      const row=/^row (\d+) · x ([\d.]+) · width (\d+)$/.exec(s.evidence);
      const match=/^mutual projection · (patch\d+) · (\d+%)$/.exec(s.evidence);
      const value=match?t(s.evidence,'双向投影 · '+match[1]+' · '+match[2]):row?t(s.evidence,'第 '+row[1]+' 行 · X '+row[2]+' · 宽 '+row[3]+' px'):term(s.evidence);
      facts.append(line,el('div',value));
    }
    if(node.unknown.length)facts.append(el('small',t('Unknown · ','未知 · ')+node.unknown.map(term).join(' / ')));
    map.onclick=event=>{
      const b=map.getBoundingClientRect(),x=(event.clientX-b.left)*620/b.width,z=(event.clientY-b.top)*300/b.height;
      const near=o=>Math.hypot(X(o)-x,Z(o)-z);
      const target=d.objects.slice().sort((a,b)=>near(a)-near(b))[0];
      if(near(target)<=34){objects.value=target.id;choose()}
    };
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
      const {relation}=evidenceState(index.get(edge.from),edge,index.get(edge.to));
      form.append(el('small',relation==='unknown'?t('Weak evidence. Verify both endpoints.','关系证据不足，请核对两端对象。'):
        t('Design relation. Check against geometry before flight.','设计关系，飞行前请对照几何验证。')));
      const rel=el('select','',{id:'semantic-relation'});
      for(const op of new Set([edge.relation,'west','east','north','south','adjacent','contains','separate','connects','distance','above','below','crosses','disconnected']))
        rel.add(new Option(term(op),op,false,op===edge.relation));
      rel.onchange=()=>{edge.relation=rel.value;edge.strength='hard';mark();refresh()};
      const gap=el('input','',{type:'number',min:0,max:600,step:.1,value:edge.gap,id:'semantic-gap'});
      gap.onchange=()=>{if(Number.isFinite(gap.valueAsNumber)){edge.gap=gap.valueAsNumber;mark();draw()}};
      form.append(field(['crosses','connects'].includes(edge.relation)?t('Deck · m','桥宽 · 米'):t('Gap · m','间距 · 米'),gap));
      form.append(field(edge.from+' → '+edge.to,rel));
    }
    try{
      const result=solve(d);
      const conflict=result.conflicts.find(c=>c.edges.length);
      if(conflict)form.append(button(t('Inspect conflict','定位冲突'),()=>{
        edges.selectedIndex=conflict.edges[0];draw();
      },'semantic-conflict'));
      status.textContent=[...result.failures,...result.warnings].slice(0,3).join(' · ')||
        t('Plan ready for geometry checks','布局可进入几何验证');
    }catch(e){status.textContent=e.message}
  };
  function refresh(){
    const key=objects.value||selected,i=edges.selectedIndex;
    objects.replaceChildren();edges.replaceChildren();
    for(const n of d.objects)objects.add(new Option(n.id+' · '+term(n.subtype),n.id,false,key===n.id));
    for(const [j,e] of d.relations.entries())edges.add(new Option([e.from,term(e.relation),e.to].join(' '),String(j),false,i===j));
    edges.disabled=!d.relations.length;
    mark();draw();
  }
  function choose(){
    const index=d.relations.findIndex(e=>[e.from,e.to].includes(objects.value));
    if(index>=0)edges.selectedIndex=index;
    draw();
  }
  objects.onchange=choose;edges.onchange=draw;
  panel.append(el('strong',t('Evidence · ','观测来源 · ')+d.sources.length+t(' sources',' 份素材')));
  const preview=d.sources[0].preview;
  if(typeof preview==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,14000}$/.test(preview))
    panel.append(el('img','',{src:preview,alt:t('Source sample','素材采样'),className:'graph-map'}));
  let restore;
  const undo=button(t('Undo optimization','撤销优化'),()=>{
    if(!restore)return;
    d=restore;restore=null;undo.disabled=true;refresh();
  },'semantic-revert');
  undo.disabled=true;
  const optimize=button(t('Preview optimization','预览优化'),()=>{
    try{
      const {doc,optimization,failures}=solve(d,{joint:true});
      if(failures.length)throw Error(failures.join(' · '));
      const {initial,best}=optimization;
      if(best.penalty>=initial.penalty){
        status.textContent=t('No lower-cost layout within budget','预算内未找到代价更低的布局');
        return;
      }
      const checked=verifySemantic(compileSemantic(doc).project);
      if(checked.failures.length)throw Error(checked.failures.join(' · '));
      restore=d;undo.disabled=false;d=doc;refresh();
      undo.textContent=t('Undo optimization','撤销优化');
      status.textContent=t('Preview · cost ','预览 · 代价 ')+initial.penalty+' → '+best.penalty+
        t(' · Generate to apply',' · 验证并生成后应用');
    }catch(error){status.textContent=error.message}
  },'semantic-optimize');
  panel.append(map,field(t('Relation lines','显示关系线'),overlay),field(t('Object','对象'),objects),facts,field(t('Relations','空间关系'),edges),form,status,optimize,undo,study,details,
    button(t('Check and generate','验证并生成'),async()=>{
      const confirmed=performance.now();
      status.textContent=t('Checking triangles…','正在检查三角网格…');
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      try{
        const revision=structuredClone(d);
        const changed=revision.objects.filter((n,i)=>JSON.stringify(n)!==JSON.stringify(source.objects[i])).map(n=>n.id);
        const edges=revision.relations.flatMap((e,i)=>JSON.stringify(e)===JSON.stringify(source.relations[i])?[]:[i]);
        if(changed.length||edges.length)revision.measurements.push({kind:'manual-edit',changed,edges});
        const begin=performance.now(),{project}=compileSemantic(revision),solved=performance.now();
        const metrics=verifySemantic(project),verified=performance.now();
        if(metrics.failures.length)throw Error(metrics.failures.join(' · '));
        await start(project);
        performance.measure('v2w.solve-and-compile',{start:begin,end:solved});
        performance.measure('v2w.mesh-verification',{start:solved,end:verified});
        performance.measure('v2w.edit-dispatched',{start:confirmed,end:performance.now()});
        for(const key of ['v2w.solve-and-compile','v2w.mesh-verification','v2w.edit-dispatched']){
          if(performance.getEntriesByName(key).length>64)performance.clearMeasures(key);
        }
      }catch(e){status.textContent=e.message}
    },'semantic-compile','primary'),
    button(t('Export plan','导出语义图'),()=>save('semantic.json',JSON.stringify(validateSemantic(d),null,2)),'semantic-export'));
  refresh();if(selected)choose();return panel;
}

export function semanticAction(files,text,result,status,start){
  let controller;
  const run=button(t('Spatial relationships','空间关系'),async()=>{
    if(controller){controller.abort();return}
    controller=new AbortController();
    const {signal}=controller;
    run.disabled=true;
    const cancel=button(t('Cancel','取消'),()=>controller?.abort(),'semantic-cancel');
    run.after(cancel);
    result.replaceChildren();status.textContent=t('Reading local evidence…','正在读取本机素材…');
    try{
      const batch=Array.from(files.files),notes=text.value.trim(),parts=[],depth=[],pairs=[];
      if(batch.length+Number(!!notes)>6||batch.reduce((n,f)=>n+f.size,0)>96000000)throw Error('6 · 96 MB');
      for(const f of batch){
        signal.throwIfAborted();
        let doc;
        if(f.size>64000000)throw Error('64 MB');
        const bytes=await f.arrayBuffer();
        const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        const info={file:f.name,sha256,bytes:f.size};
        if(/\.depth\.json$/i.test(f.name)){
          if(f.size>24000000)throw Error('24 MB');
          depth.push({packet:JSON.parse(new TextDecoder().decode(bytes)),info});continue;
        }else if(/\.pairs\.json$/i.test(f.name)){
          if(f.size>64000)throw Error('64 kB');
          pairs.push(JSON.parse(new TextDecoder().decode(bytes)));continue;
        }else if(/\.json$/i.test(f.name)){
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
      if(depth.length||pairs.length){
        if(depth.length===1&&!pairs.length)parts.push(depthScene(depth[0].packet,depth[0].info));
        else{
          const ref=depth.find(d=>d.info.sha256===pairs[0]?.reference);
          const others=pairs.map(registration=>({...depth.find(d=>d.info.sha256===registration.current),registration}));
          if(!ref||depth.length!==others.length+1||others.some(o=>!o.packet))
            throw Error(t('Each extra depth file needs a matching .pairs.json.','每份补充深度文件都需要对应的 .pairs.json 配准结果。'));
          parts.push(depthViews(ref,others));
        }
      }
      if(notes)parts.push(brief(notes,parts[0]?.seed));
      if(!parts.length)throw Error(t('Choose a file or describe the place first.','请先选择素材或描述想要的空间。'));
      const doc=fuse(parts);
      const views=doc.measurements.filter(m=>m.kind==='depth-reprojection');
      const supported=views.filter(m=>m.status==='INFERRED').length;
      const count=views.length?supported+' / '+views.length+t(' extra views matched. ',' 个补充视角已匹配。'):'';
      status.textContent=doc.measurements.some(m=>m.kind==='point-map')?
        count+t('Estimated patches. Check scale and category before generating.','推断表面。生成前请核对比例与类别。'):'';
      result.append(semanticEditor(doc,start));result.scrollIntoView({block:'nearest'});
    }catch(e){status.textContent=e.message}
    finally{controller=null;run.disabled=false;cancel.remove()}
  },'semantic-analyze');
  return run;
}
