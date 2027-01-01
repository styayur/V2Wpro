import {coastAction} from './coast-inverse.js';
import {local as t} from './locale.js';
import {el,field,button,box} from './popover.js';
import {makeProject} from '../src/project.js';
import {localVideo} from './local-video.js';
import {semanticAction} from './semantics.js';
import {spatialAction} from './spatial.js';
import {themes} from '../stream/index.js';

function measure(frame){
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=54;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(frame,0,0,96,54);
  const pixels=ctx.getImageData(0,0,96,54).data;
  const rgb=[0,0,0],rows=[];let edges=0;
  for(let j=0;j<54;j++){
    let l=0;
    for(let i=0;i<96;i++){
      const k=(j*96+i)*4;
      for(let c=0;c<3;c++)rgb[c]+=pixels[k+c];
      l+=pixels[k+1];
      if(i)edges+=Math.abs(pixels[k+1]-pixels[k-3]);
    }
    rows.push(l/96);
  }
  const changes=rows.slice(1).map((l,i)=>Math.abs(l-rows[i]));
  return {rgb:rgb.map(a=>Math.round(a/5184)),contrast:Math.round(edges/5130),
    strongestRow:1+changes.indexOf(Math.max(...changes)),grid:[96,54]};
}
function once(el,type){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(false),12000);
    const ok=()=>finish(true),bad=()=>finish(false);
    function finish(success){
      clearTimeout(timer);el.removeEventListener(type,ok);el.removeEventListener('error',bad);
      if(success)resolve();else reject(Error(t('Cannot decode this file','无法解码此文件')));
    }
    el.addEventListener(type,ok);el.addEventListener('error',bad);
  });
}
async function frames(file,buffer){
  if(file.type.startsWith('image/')){
    const bitmap=await createImageBitmap(file);
    try{return [measure(bitmap)]}finally{bitmap.close()}
  }
  const media=localVideo(buffer,file.type);
  if(!media)throw Error(t('Expected an image or supported video','请选择图像或支持的视频'));
  const video=document.createElement('video');
  video.muted=true;video.playsInline=true;video.preload='auto';
  // The decoder receives only the local bytes under a known media type.
  const url=URL.createObjectURL(media);
  try{
    const loaded=once(video,'loadeddata');
    video.src=url;await loaded;
    if(!Number.isFinite(video.duration)||video.duration<=0)throw Error('duration');
    const samples=[];
    for(const portion of [.05,.26,.49,.72,.93]){
      const ready=once(video,'seeked');video.currentTime=portion*video.duration;await ready;
      samples.push({...measure(video),seconds:video.currentTime});
    }
    // Retain the opening frame plus the largest colour changes.
    const changes=samples.slice(1).map((s,i)=>({s,delta:Math.hypot(...s.rgb.map((v,k)=>v-samples[i].rgb[k]))}));
    return [samples[0],...changes.sort((a,b)=>b.delta-a.delta).slice(0,2).map(x=>x.s)].sort((a,b)=>a.seconds-b.seconds);
  }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
async function analyze(file){
  if(file.size>64000000)throw Error('64 MB');
  const buffer=await file.arrayBuffer();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
  const source={kind:'measured',file:file.name,sha256:digest,bytes:file.size};
  if(/\.glb$/i.test(file.name)){
    const view=new DataView(buffer);
    if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==file.size||
        view.getUint32(16,true)!==0x4e4f534a||view.getUint32(12,true)>2000000)throw Error('GLB 2');
    const gltf=JSON.parse(new TextDecoder().decode(buffer.slice(20,20+view.getUint32(12,true))));
    if(!Array.isArray(gltf.meshes)||!gltf.meshes.length)throw Error('GLB meshes');
    return {...source,meshes:gltf.meshes.length,nodes:gltf.nodes?.length??0};
  }
  if(/\.txt$/i.test(file.name)){
    if(file.size>6000)throw Error('6 kB');
    return {...source,kind:'authored',brief:await file.text()};
  }
  return {...source,frames:await frames(file,buffer)};
}
export function referencePanel(menu,start){
  const input=el('input','',{type:'file',multiple:true,accept:'image/*,video/*,.glb,.txt,.json'});
  const text=el('textarea','',{rows:3,maxLength:1200,id:'brief'});
  const report=el('pre'),result=box('content');
  const run=button(t('Colour study','配色研究'),async()=>{
    if(!input.files.length&&!text.value.trim())throw Error(t('Add a reference','请添加素材'));
    if(input.files.length>6)throw Error('≤ 6');
    run.disabled=true;result.replaceChildren();report.textContent=t('Reading…','分析中…');
    try{
      const sources=[];
      for(const file of input.files)sources.push(await analyze(file));
      if(text.value)sources.push({kind:'authored',brief:text.value});
      const brief=sources.map(s=>s.brief??'').join(' ');
      const samples=sources.flatMap(s=>s.frames??[]);
      const avg=fn=>samples.reduce((sum,s)=>sum+fn(s),0)/samples.length;
      const theme=themes[/洞|地下|cave|vault/i.test(brief)?2:/丝|织|silk|ribbon/i.test(brief)?1:0];
      const rules={};
      if(samples.length){
        rules.warmth=avg(s=>s.rgb[0]-s.rgb[2])/510;
        rules.sunlight=.55+avg(s=>s.rgb[1])/180;
        rules.relief=.75+Math.min(.65,avg(s=>s.contrast)/68);
      }
      if(theme!==themes[1]&&/林|forest|tree/i.test(brief))rules.forest=1;
      if(/谷|valley/i.test(brief))rules.valley=1.4;
      const count=sources.reduce((n,s)=>n+(s.meshes||0),0);
      if(theme===themes[0]&&count)rules.settlement=Math.min(1,.35+count/32);
      let seed=2166136261;
      for(const char of JSON.stringify(sources))seed=Math.imul(seed^char.charCodeAt(0),16777619)>>>0;
      sources.push({kind:'procedural',method:'reference-map/1',theme,rules});
      const project=makeProject(theme,seed,t('Reference','参考世界')+' '+seed,rules,sources);
      report.textContent=JSON.stringify(sources,null,2);
      result.append(button(t('Generate from these rules','根据规则生成'),()=>start(project),'from-source','primary'));
    }finally{run.disabled=false}
  },'analyze-source','primary');
  menu.show(t('References','从素材生成'),box('content',
    el('p',t('Spatial relationships combines up to six references, including a brief. Select an anchor to inspect its evidence before building.',
      '空间语义可合并最多六份输入，设计说明计一份。点选图上的锚点，检查证据后再生成。')),
    el('p',t('Local measurements guide colour and relief. Keywords include cave, silk, forest and valley. GLB mesh counts influence settlement. This is an approximation.',
    '本地测量影响颜色与起伏。关键词包括洞、丝、林、谷。GLB 网格数影响聚落。生成结果是近似表达。')),
    el('small',t('Infer coast rules accepts a reference or v2w-points/1 cloud. Try “shipyard, pitch 28”. Both coast rules and spatial relationships accept paired depth files and a .pairs.json registration.',
      '反演海岸规则可用一份参考或 v2w-points/1 点云。试写“船厂，节距 28”。该工具和空间关系均支持两份深度文件与对应的 .pairs.json 配准结果。')),
    field(t('Images, video, text, GLB or JSON · up to 6','图像、视频、文本、GLB 或 JSON · 最多 6 个'),input),field(t('Design brief','设计说明'),text),semanticAction(input,text,result,report,start),coastAction(input,text,result,report,start),spatialAction(input,text,result,report,start),result,report,run));
}
