import {local as t} from './locale.js';
import {el,box,button,field,save} from './popover.js';
import {scene,addBuilding,addBrief,addFilm,addImage,observe,frameSize,readScene} from '../src/vision.js';
import {localVideo} from './local-video.js';
import {compileScene} from '../src/scene.js';
const frame=(image,seconds,analyzer=observe)=>{
  const c=document.createElement('canvas'),[w,h]=frameSize;
  c.width=w;c.height=h;
  const ctx=c.getContext('2d');
  ctx.drawImage(image,0,0,w,h);
  const bytes=ctx.getImageData(0,0,w,h).data;
  return analyzer(bytes.filter((_,i)=>i%4!==3),seconds);
};
function ready(el,what){
  return new Promise((resolve,reject)=>{
    const done=ok=>{
      clearTimeout(timer);
      el.removeEventListener(what,success);el.removeEventListener('error',fail);
      if(ok)resolve();else reject(Error(t('Media decoding failed','无法解码素材')));
    };
    const success=()=>done(true),fail=()=>done(false),timer=setTimeout(fail,12000);
    el.addEventListener(what,success);el.addEventListener('error',fail);
  });
}
export async function input(file,info,bytes,analyzer,signal){
  let bestEnergy=-1;
  function reference(image,time){
    const measurement=frame(image,time,analyzer);
    if(analyzer&&measurement.energy>bestEnergy){
      const c=document.createElement('canvas');c.width=240;c.height=135;
      c.getContext('2d').drawImage(image,0,0,240,135);
      const url=c.toDataURL('image/jpeg',.54);
      if(url.length<14000){info.preview=url;info.previewSeconds=time;bestEnergy=measurement.energy}
    }
    return measurement;
  }
  const g=scene();
  if(/\.json$/i.test(file.name)){
    if(file.size>160000)throw Error('160 kB');
    return readScene(JSON.parse(await file.text()));
  }
  if(/\.glb$/i.test(file.name))return addBuilding(g,new Uint8Array(bytes),info);
  if(/\.txt$/i.test(file.name))return addBrief(g,await file.text(),info);
  if(/^image\/(png|jpeg|webp)$/.test(file.type)){
    const bitmap=await createImageBitmap(file);
    try{
      if(bitmap.width*bitmap.height>16777216)throw Error('16 MP');
      const f=reference(bitmap,0);return analyzer?f:addImage(g,f,info);
    }finally{bitmap.close()}
  }
  const media=localVideo(bytes,file.type);
  if(!media)throw Error(t('Unsupported format','不支持此格式'));
  const video=document.createElement('video'),url=URL.createObjectURL(media);
  video.muted=true;video.playsInline=true;video.preload='auto';
  try{
    const open=ready(video,'loadeddata');video.src=url;await open;
    if(!Number.isFinite(video.duration)||video.duration<=0||video.videoWidth*video.videoHeight>16777216)throw Error('duration / resolution');
    const samples=[];
    const duration=video.duration;
    for(let i=0;i<Math.min(analyzer?144:36,duration*4);i++){
      signal?.throwIfAborted();
      const time=Math.min(duration-.001,(i+.5)/4);
      if(analyzer&&samples.length&&time<=samples.at(-1).time)break;
      const seek=ready(video,'seeked');video.currentTime=Math.max(0,time);await seek;
      if(analyzer&&Math.abs(video.currentTime-time)>.25)throw Error('Video seek mismatch');
      samples.push(reference(video,analyzer?time:video.currentTime));
    }
    return analyzer?samples:addFilm(g,samples,info);
  }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}

export function graphEditor(graph,apply,caption){
  const g=structuredClone(readScene(graph)),content=box('content');
  const select=el('select','',{id:'graph-object'});
  const labels={bend:t('River bend','河曲'),hall:t('Hall','建筑'),plaza:t('Plaza','广场'),waypoint:t('Gate','航门'),grove:t('Grove','林地'),rock:t('Rock','岩体'),beacon:t('Beacon','标记')};
  const canvas=el('canvas','',{width:540,height:270,className:'graph-map'});
  canvas.setAttribute('aria-label',t('Spatial plan, north up','空间平面图，北向上'));
  const context=canvas.getContext('2d'),desc=el('small'),form=box(),details=el('details');
  const json=el('textarea','',{rows:9,id:'scene-json',spellcheck:false});
  const axis=i=>g.nodes.map(p=>p.position[i]);
  const mid=a=>(Math.min(...a)+Math.max(...a))/2,range=a=>Math.max(...a)-Math.min(...a);
  const map={x:mid(axis(0)),z:mid(axis(2)),k:Math.min(485/Math.max(1,range(axis(0))),218/Math.max(1,range(axis(2))),1.7)};
  const show=()=>{
    const n=g.nodes[select.selectedIndex];
    const X=n=>270+(n.position[0]-map.x)*map.k,Z=n=>135+(n.position[2]-map.z)*map.k;
    context.clearRect(0,0,540,270);
    context.fillStyle='#ece8db';context.fillRect(0,0,540,270);
    context.lineWidth=2;context.strokeStyle='#9d9483';
    const nodes=new Map(g.nodes.map(p=>[p.id,p]));
    for(const e of g.edges){
      const a=nodes.get(e.from),b=nodes.get(e.to);
      context.beginPath();context.moveTo(X(a),Z(a));context.lineTo(X(b),Z(b));context.stroke();
    }
    for(const p of g.nodes){
      context.fillStyle=p===n?'#cf542b':p.kind==='bend'?'#258ba5':p.kind==='grove'?'#487e41':'#345052';
      context.fillRect(X(p)-5,Z(p)-5,10,10);
      context.font='14px sans-serif';context.fillText(p.id,X(p)+8,Z(p)+4);
    }
    form.replaceChildren();
    for(const [label,arr,index,id] of [[t('East · m','东向 · 米'),n.position,0,'x'],[t('South · m','南向 · 米'),n.position,2,'z'],
      [t('Height · m','高度 · 米'),n.scale,1,'h'],[t('Width · m','宽度 · 米'),n.scale,0,'w']]){
      const f=el('input','',{type:'number',id:'node-'+id,value:arr[index],step:.1});
      if(n.kind==='bend'&&arr===n.scale&&index===1)continue;
      if(n.kind==='waypoint'&&arr===n.scale&&index===1)f.min='12';
      f.onchange=()=>{if(Number.isFinite(f.valueAsNumber)){arr[index]=f.valueAsNumber;json.value=JSON.stringify(g,null,2);show()}};
      form.append(field(label,f));
    }
    desc.textContent=n.evidence+' · '+t('Confidence','置信度')+' '+Math.round(n.confidence*100)+'% · '+t('Unknown','未知')+' '+n.unknown.join(' / ');
  };
  for(const node of g.nodes)select.add(new Option(node.id+' · '+labels[node.kind],node.id));
  select.onchange=show;
  canvas.onclick=e=>{
    const bounds=canvas.getBoundingClientRect();
    const x=((e.clientX-bounds.left)/bounds.width*540-270)/map.k+map.x,z=((e.clientY-bounds.top)/bounds.height*270-135)/map.k+map.z;
    select.value=g.nodes.slice().sort((a,b)=>Math.hypot(a.position[0]-x,a.position[2]-z)-Math.hypot(b.position[0]-x,b.position[2]-z))[0].id;show();
  };
  json.value=JSON.stringify(g,null,2);
  details.append(el('summary',t('Relations and evidence · JSON','关系与证据 · JSON')),json);
  content.append(el('strong',g.nodes.length+t(' objects · ',' 个对象 · ')+g.edges.length+t(' relations',' 条关系')),
    canvas,field(t('Object','对象'),select),desc,form,details,
    button(caption,()=>apply(readScene(JSON.parse(json.value))),'compile-scene','primary'),
    button(t('Export graph','导出场景图'),()=>save('scene.json',new Blob([JSON.stringify(readScene(JSON.parse(json.value)),null,2)],{type:'application/json'})),'save-scene'));
  show();return content;
}
export function spatialAction(files,brief,result,report,start){
  const action=button(t('Extract spatial plan','提取空间布局'),async()=>{
    action.disabled=true;result.replaceChildren();report.textContent=t('Analyzing…','分析中…');
    try{
      if(files.files.length>1)throw Error(t('Use one asset and an optional brief','请使用一份素材，可附加说明'));
      const file=files.files[0];
      if(!file&&!brief.value.trim())throw Error(t('Add a reference','请添加素材'));
      let g=scene();
      if(file){
        if(file.size>64000000)throw Error('64 MB');
        const raw=await file.arrayBuffer();
        const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
        g=await input(file,{file:file.name,sha256,bytes:file.size},raw);
      }
      if(brief.value.trim())addBrief(g,brief.value.trim());
      report.textContent='';
      result.append(graphEditor(g,graph=>start(compileScene(graph)),t('Generate world','生成世界')));
    }catch(e){report.textContent=e.message;throw e}
    finally{action.disabled=false}
  },'extract-scene','primary');
  return action;
}
