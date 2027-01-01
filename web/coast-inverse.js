import {local as t} from './locale.js';
import {el,button,field} from './popover.js';
import {input as sample} from './spatial.js';
import {inspectFrame,film,photograph} from '../src/observations.js';
import {depthViews} from '../src/depth-views.js';
import {depthScene} from '../src/depth-scene.js';
import {migrate} from '../src/semantic.js';
import {inferCoast} from '../src/coast-inverse.js';
import {settings} from '../src/project.js';

async function registeredDepths(batch){
  const depths=new Map(),pairs=[];
  if(batch.length>6||batch.reduce((n,f)=>n+f.size,0)>96000000)throw Error('6 · 96 MB');
  for(const file of batch){
    if(/\.pairs\.json$/i.test(file.name)){
      if(file.size>64000)throw Error('64 kB');
      pairs.push(JSON.parse(await file.text()));
    }else{
      if(!/\.depth\.json$/i.test(file.name)||file.size>24000000)
        throw Error(t('Use a single reference or registered depth views.','请使用一份素材或已配准的深度视图。'));
      const bytes=await file.arrayBuffer();
      const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      depths.set(sha256,{packet:JSON.parse(new TextDecoder().decode(bytes)),info:{file:file.name,sha256}});
    }
  }
  const ref=depths.get(pairs[0]?.reference),others=pairs.map(registration=>({...depths.get(registration.current),registration}));
  if(!ref||depths.size!==others.length+1||batch.length!==2*others.length+1||others.some(o=>!o.packet))
    throw Error(t('Select each depth and its registration.','请选择每个深度文件和对应的配准结果。'));
  return depthViews(ref,others);
}

export function coastAction(files,text,result,status,start){
  const run=button(t('Infer coast rules','反演海岸规则'),async()=>{
    const batch=Array.from(files.files);
    run.disabled=true;
    status.textContent=t('Reading geometry…','正在读取几何…');result.replaceChildren();
    try{
      const [file]=batch,request={text:text.value.trim()};
      if(batch.length>1)request.doc=await registeredDepths(batch);
      else if(file){
        if(file.size>64000000)throw Error('64 MB');
        const bytes=await file.arrayBuffer();
        const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        const source=request.source={file:file.name,sha256};
        if(/\.glb$/i.test(file.name))request.glb=new Uint8Array(bytes);
        else if(/\.txt$/i.test(file.name)){
          if(file.size>24000)throw Error('24 kB');
          request.text+=(await file.text());
        }
        else if(/\.json$/i.test(file.name)){
          if(file.size>24000000)throw Error('24 MB');
          const packet=JSON.parse(new TextDecoder().decode(bytes));
          if(packet.format==='v2w-points/1')request.cloud=packet;
          else request.doc=/\.depth\.json$/i.test(file.name)?depthScene(packet,source):migrate(packet);
        }else{
          const data=await sample(file,source,bytes,inspectFrame,new AbortController().signal);
          request.doc=Array.isArray(data)?film(data,source,8131):photograph(data,source,8131);
        }
      }
      if(!run.isConnected||files.files.length!==batch.length||batch.some((f,i)=>files.files[i]!==f))return;
      const {project,evidence}=inferCoast(request),fit=evidence.repetition;
      const spacing=el('input','',{id:'coast-spacing',type:'number',min:18,max:48,step:.001,value:project.rules.baySpacing});
      const name={shipyard:t('Shipwright Bay','造船湾'),strait:t('Glass Strait','琉璃海峡'),highport:t('Amber Heights','琥珀山港')};
      if(evidence.views){
        const {frames,matched,corrected}=evidence.views;
        result.append(el('output',matched+' / '+(frames-1)+t(' matched views · ',' 个匹配视角 · ')+
          corrected+t(' with regional depth correction',' 个使用局部深度校正'),{id:'coast-matches'}));
      }
      if(fit.alternatives){
        result.append(el('small',t('Comparable fits. Choose a spacing to try.','存在多种近似解释，请选择要试用的节距。')));
        for(const [i,proposal] of fit.alternatives.entries()){
          result.append(button(proposal.pitch+' m · '+proposal.members.length+t(' sites',' 处观测'),
            ()=>{spacing.value=String(proposal.pitch)},'coast-option-'+i));
        }
      }
      result.append(el('h3',name[project.theme]+' · '+evidence.components+t(' components',' 个几何单元')),
        el('p',fit.status==='INFERRED'?t('Repeated row','重复队列')+' · '+fit.members.length+t(' observations',' 个观测')+
          ' · '+fit.holes+t(' gaps',' 个缺口')+' · '+t('RMS residual ','均方根残差 ')+fit.rms:
          t('No unambiguous spacing. Start with the theme or brief.','未发现唯一可辨节距。采用主题或说明中的初值。')),
        el('small',evidence.metric==='declared'?t('The source declares metres. Check scale, missing bays and function.',
          '源文件声明以米计。请核对比例、缺失开间和用途。'):t('Real scale is unknown. These are design values.','实际比例未知，以下为设计值。')),
        field(t('Bay spacing · m','开间节距 · 米'),spacing),
        button(t('Build coast','生成海岸'),()=>{
          const rules=settings(project.theme,{...project.rules,baySpacing:spacing.valueAsNumber});
          start({...project,name:name[project.theme],rules});
        },'coast-build','primary'));
      status.textContent=JSON.stringify(evidence,null,2);
      result.scrollIntoView({block:'nearest'});
    }finally{run.disabled=false}
  },'infer-coast');
  return run;
}
