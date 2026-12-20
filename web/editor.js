import {local as t} from './locale.js';
import {el,box,safe,button,field} from './popover.js';
import {settings,looks,modes} from '../src/project.js';
import {limits} from '../stream/index.js';
import {seedOf} from './library.js';
const ruleNames={
  scale:['Terrain scale','地貌尺度'],relief:['Relief','地形起伏'],valley:['Valley width','河谷宽度'],
  shafts:['Secondary shafts','次级天井'],forest:['Vegetation','植被密度'],settlement:['Terraces','聚落密度'],
  links:['Crossings','支路连通'],width:['Road width','主路宽度'],water:['Water level offset · m','水位偏移 · 米'],
  sunlight:['Light intensity','光照强度'],mist:['Atmosphere','大气浓度'],warmth:['Material warmth','材质冷暖'],
  speed:['Cruise · m/s','漫游速度 · 米/秒'],radius:['Body radius · m','运动半径 · 米']
};
function slider(key,label,value,[min,max],onChange,step=.01){
  const input=el('input','',{id:key,type:'range',min,max,step,value});
  const output=el('output',String(value));
  const row=el('label',label,{className:'range'});row.append(output,input);
  input.oninput=()=>{output.value=input.value};
  input.onchange=safe(()=>onChange(input.valueAsNumber));
  return row;
}
export function description({runtime,p}){
  const selected=runtime?.selected;
  const list=el('dl');
  function item(label,value){list.append(el('dt',label),el('dd',String(value)))}
  item(t('World','世界'),selected?.id??p.name);item(t('Seed','种子'),p.seed);item(t('Generator','生成器'),p.generator);
  if(selected){
    item(t('Tile / triangle','区块 / 三角面'),selected.key+' / '+selected.face);
    item(t('Rule','规则'),selected.rule+' · '+selected.layout);
    item(t('Local mesh fingerprint','局部网格指纹'),selected.fingerprint.toString(16));
    item(t('Point · m','坐标 · 米'),selected.point.toArray().map(n=>n.toFixed(1)).join(', '));
    item(t('Source','来源'),selected.far?t('Outlook · visual only','远景代理 · 仅显示'):t('Generated triangles','程序化生成三角面'));
  }
  return list;
}
export function editing(state,menu,saveCurrent){
  const {runtime}=state;
  function edit(p){
    if(state.compare){state.compare=false;runtime.change(state.p)}
    if(JSON.stringify(p.rules)===JSON.stringify(state.p.rules)&&p.seed===state.p.seed)return;
    state.undo.push(state.p);if(state.undo.length>40)state.undo.shift();state.redo=[];state.p=p;
    runtime.change(p);
  }
  function editor(replace=false){
    const p=state.compare?state.origin:state.p,body=box();
    const historyButton=(title,id,a,b)=>{
      const item=button(title,()=>{state[b].push(state.p);state.p=state[a].pop();runtime.change(state.p);editor(true)},id);
      item.disabled=state.compare||!state[a].length;return item;
    };
    const tools=box('bar',historyButton(t('Undo','撤销'),'undo','undo','redo'),historyButton(t('Redo','重做'),'redo','redo','undo'),
      button(state.compare?t('After','修改后'):t('Before','修改前'),()=>{
        state.compare=!state.compare;runtime.change(state.compare?state.origin:state.p);editor(true);
      },'compare'),button(t('Defaults','默认'),()=>{
        edit({...state.p,rules:settings(p.theme)});editor(true);
      },'defaults'));
    body.append(tools);
    if(p.theme!=='luminous-subterra')body.append(
      el('small',t('Scale, relief and width shape the lower valleys.','尺度、起伏与河谷宽度作用于下方的沟谷。')),
      button(t('See valley','前往谷底'),()=>runtime.pose('lower')),
      button(t('Return to islands','返回上层'),()=>runtime.pose('orbit')));
    const seed=el('input','',{type:'number',id:'gen-seed',min:0,max:4294967295,value:p.seed});
    const apply=button(t('Regenerate','重新生成'),()=>{
      edit({...state.p,seed:seedOf(seed.value)});editor(true);
    },'regenerate');
    body.append(field(t('Seed','种子'),seed),apply);
    const json=el('textarea','',{rows:8,value:JSON.stringify(p.rules,null,2),spellcheck:false,id:'rule-json'});
    for(const [k,value] of Object.entries(p.rules)){
      body.append(slider('gen-'+k,t(...ruleNames[k]),value,limits[k]??looks[k],n=>{
        edit({...state.p,rules:settings(p.theme,{...state.p.rules,[k]:n})});
        json.value=JSON.stringify(state.p.rules,null,2);tools.children[0].disabled=!state.undo.length;tools.children[1].disabled=true;
      },['speed','water'].includes(k)?1:.01));
    }
    const advanced=el('details');
    advanced.append(el('summary',t('Advanced rules','高级规则')),field('JSON',json),button(t('Apply rules','应用规则'),()=>{
      const rules=settings(p.theme,JSON.parse(json.value));edit({...state.p,rules});editor(true);
    },'apply-json'));
    body.append(advanced,button(t('Save project','保存工程'),()=>saveCurrent(),'save-genesis','primary'));
    if(state.compare)for(const item of body.querySelectorAll('input,textarea,button:not(#compare)'))item.disabled=true;
    menu.show(t('Genesis · Rules','Genesis · 生成规则'),body,'panel',replace);
  }
  const names=[['Orbit','自由环绕'],['Overview','俯瞰'],['Fly','第一人称'],['Focus here','对象特写'],['Section','剖视'],['Surface','地表'],['Underpass','地下 / 谷底']];
  function cameraMenu(){
    const content=box(),choices=box('choices');
    modes.forEach((mode,i)=>{
      const b=button(t(...names[i]),()=>{
        runtime.pose(mode);
        if(mode==='section'){
          content.querySelector('.range')?.remove();
          content.append(slider('cut',t('Cut height · m','剖切高度 · 米'),runtime.view().cut,[-650,600],n=>runtime.cut=n,1));
        }else menu.close();
      },'view-'+mode);
      b.disabled=mode==='detail'&&!runtime.selected;choices.append(b);
    });
    const quality=el('select','',{id:'quality'});
    for(const [key,en,zh] of [['auto','Auto','自动'],['full','Full resolution','完整分辨率'],['economy','Economy','节能']])
      quality.add(new Option(t(en,zh),key));
    quality.value=runtime.stats.quality;quality.onchange=()=>runtime.changeQuality(quality.value);
    content.append(choices,field(t('Resolution','分辨率'),quality));menu.show(t('View','观察方式'),content);
  }
  function inspect(){
    const body=box(),labels=[['Render','渲染几何'],['Collision mesh','碰撞网格'],['Main routes','主航路'],['Tile bounds','区块边界'],['Underground hints','地下通道提示'],['Body radius','机体半径']];
    Object.keys(runtime.layers).forEach((key,i)=>{
      const input=el('input','',{type:'checkbox',checked:runtime.layers[key],id:'layer-'+key});
      input.onchange=()=>{runtime.layers[key]=input.checked;runtime.refresh()};
      const row=field(t(...labels[i]),input);row.prepend(input);body.append(row);
    });
    const stats=el('dl','',{id:'stats'});
    function refresh(){
      const s=runtime.stats;
      stats.replaceChildren();
      for(const [name,n] of [
        [t('Near / resident','近景 / 驻留'),s.near+' / '+s.tiles],
        [t('Loaded / evicted','加载 / 释放'),s.loaded+' / '+s.unloaded],
        [t('Triangles / draws','三角面 / 绘制'),s.triangles+' / '+s.drawCalls],
        [t('Vertex buffers · MiB','顶点缓冲 · MiB'),(s.bytes/1048576).toFixed(2)],
        [t('Hit / wait','碰撞 / 等待'),s.hits+' / '+s.stalls],
        [t('Resolution','分辨率'),Math.round(s.scale*100)+'%'],
        [t('Reused buffers','缓冲复用'),s.reused],
        [t('Water · m','水位 · 米'),s.water],
        [t('Camera margin · m','相机净空 · 米'),s.pending||!['surface','flight','lower'].includes(s.mode)?'—':
          (runtime.clearance>=100-state.p.rules.radius?'≥ ':'')+runtime.clearance.toFixed(2)]
      ])stats.append(el('dt',name),el('dd',String(n)));
    }
    refresh();
    body.append(stats,button(t('Update sample','更新采样'),refresh),
      el('small',t('Camera margin uses nearby triangles. Routes and spheres are planning aids. Only recorded flights verify motion.',
        '净空测自近景三角面。航路和球体仅供规划，运动结果以实飞记录为准。')),description(state));
    if(runtime.stats.lastFailure||!runtime.stats.near)
      body.append(button(t('Retry terrain','重试地形加载'),()=>runtime.retry(),'retry-terrain'));
    const details=el('details');
    details.append(el('summary',t('Rules & evidence','规则与证据')),el('pre',JSON.stringify({rules:state.p.rules,sources:state.p.sources},null,2)));
    body.append(details);menu.show(t('World Inspector','世界检查器'),body);
  }
  return {editor,cameraMenu,inspect};
}
