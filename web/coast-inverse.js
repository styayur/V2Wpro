import {local as t} from './locale.js';
import {el,button,field} from './popover.js';
import {input as sample} from './spatial.js';
import {inspectFrame,film,photograph} from '../src/observations.js';
import {depthScene} from '../src/depth-scene.js';
import {migrate} from '../src/semantic.js';
import {inferCoast} from '../src/coast-inverse.js';
import {settings} from '../src/project.js';

export function coastAction(files,text,result,status,start){
  const run=button(t('Infer coast rules','反演海岸规则'),async()=>{
    const batch=Array.from(files.files);
    if(batch.length>1)throw Error(t('Choose one reference. For several views use Spatial relationships.','请选择一份参考。多视角请用空间关系。'));
    run.disabled=true;
    status.textContent=t('Reading geometry…','正在读取几何…');result.replaceChildren();
    try{
      const [file]=batch,request={text:text.value.trim()};
      if(file){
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
      if(!run.isConnected||files.files[0]!==file)return;
      const {project,evidence}=inferCoast(request),fit=evidence.repetition;
      const spacing=el('input','',{id:'coast-spacing',type:'number',min:18,max:48,step:.001,value:project.rules.baySpacing});
      const name={shipyard:t('Shipwright Bay','造船湾'),strait:t('Glass Strait','琉璃海峡'),highport:t('Amber Heights','琥珀山港')};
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
