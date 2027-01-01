import {memoryPanel} from './atlas.js';
import {atlasSurvey,reviseAtlas} from '../stream/memory.js';
import {surveyCoast} from '../src/survey.js';
import {isCosmos,cosmosLimits,cosmosPath,coastSurvey} from '../stream/cosmos.js';
import {local as t} from './locale.js';
import {el,box,safe,button,field} from './popover.js';
import {geometryRules,settings,looks,modes,syncAtlas,withAtlas} from '../src/project.js';
import {limits,limitsGeo,isGeo,basin,watershed,generateTile} from '../stream/index.js';
import {galleryStudy} from './gallery.js';
import {semanticEditor} from './semantics.js';
import {graphEditor} from './spatial.js';
import {compileScene} from '../src/scene.js';
import {seedOf} from './library.js';
const ruleNames={
  uplift:['Fault uplift','断层抬升'],fractures:['Coast breakup','海岸破碎度'],industry:['Industrial density','工业密度'],
  canopy:['Tree cover','林冠覆盖'],baySpacing:['Bay spacing · m','开间节距 · 米'],
  designSpeed:['Design speed · m/s','设计速度 · 米/秒'],hull:['Hull radius · m','机体半径 · 米'],
  turnRadius:['Min. turn radius · m','最小转弯半径 · 米'],acceleration:['Max. normal acceleration · m/s²','法向加速度上限 · 米/秒²'],
  reaction:['Reaction time · s','反应时间 · 秒'],maneuver:['Max. turn rate · rad/s','转向角速度上限 · 弧度/秒'],
  followHeight:['Deck separation · m','贴面高度 · 米'],
  erosion:['Incision','侵蚀近似'],discharge:['Flow width','河道流量尺度'],meander:['Meander','河曲弯度'],
  rain:['Rainfall','降水'],temperature:['Temperature','气温'],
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
    const doc=p.sources.find(s=>s.kind==='semantic')?.graph;
    const object=doc?.objects?.find(n=>selected.id.endsWith('.anchor.'+n.id));
    if(object){
      item(t('Evidence','证据'),object.id+' · '+t('Heuristic ','启发式评分 ')+object.confidence.toFixed(2));
      for(const s of object.support??[object])item(doc.sources[s.source].file,s.evidence);
      item(t('Unknown','未知'),object.unknown.join(' · '));
    }
    item(t('Rule','规则'),selected.rule+' · '+selected.layout);
    item(t('Local mesh fingerprint','局部网格指纹'),selected.fingerprint.toString(16));
    item(t('Point · m','坐标 · 米'),selected.point.toArray().map(n=>n.toFixed(1)).join(', '));
    item(t('Source','来源'),selected.far?t('Outlook · visual only','远景代理 · 仅显示'):t('Generated triangles','程序化生成三角面'));
  }
  return list;
}
export function editing(state,menu,saveCurrent){
  const {runtime}=state;
  // A regeneration clears selection. Keep the selected owner through preview,
  // undo and density adjustments until this menu is closed.
  const selectedCell=runtime.selected?.key.split(',').map(Number)??[0,0];
  const gallery=galleryStudy(runtime,menu,edit);
  function edit(p){
    if(state.compare){state.compare=false;runtime.change(state.p)}
    p=syncAtlas(p);
    if(p.atlas===state.p.atlas&&JSON.stringify(p.rules)===JSON.stringify(state.p.rules)&&p.seed===state.p.seed&&p.sources===state.p.sources)return;
    state.undo.push(state.p);if(state.undo.length>40)state.undo.shift();state.redo=[];state.p=p;
    runtime.change(p);
  }
  function editor(replace=false,openMemory=false){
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
    const semantic=p.sources.find(s=>s?.kind==='semantic');
    if(!state.compare&&semantic&&p.rules.galleries?.length)body.append(gallery(p,semantic.graph));
    if(semantic&&isGeo(p.theme))body.append(button(t('Spatial relationships','空间关系'),()=>{
      const doc=structuredClone(semantic.graph);
      doc.seed=p.seed;
      menu.show(t('Spatial relationships','空间关系'),semanticEditor(doc,q=>{
        if(q.theme!==p.theme)throw Error('Theme mismatch');
        const {galleries,paths,plan,...rest}=p.rules;
        edit({...p,sources:q.sources,rules:settings(p.theme,{...rest,...q.sources[0].graph.intent,
          plan:q.rules.plan,...(q.rules.galleries?{galleries:q.rules.galleries}:{}),...(q.rules.paths?{paths:q.rules.paths}:{})})});
        editor(true);
      },runtime.selected?.id.split('.anchor.')[1]));
    },'edit-semantic'));
    const scene=p.sources.find(s=>s?.kind==='scene'&&s.graph);
    if(scene&&isGeo(p.theme))body.append(button(t('Scene graph','场景图'),()=>{
      menu.show(t('Scene graph','场景图'),graphEditor(scene.graph,g=>{
        const [dx,dz]=scene.placement??[0,0];
        const q=compileScene(g,{dx,dz,seed:p.seed});
        if(q.theme!==p.theme)throw Error(t('Import a new theme from the library','请从世界库导入其他主题'));
        edit({...p,sources:q.sources,rules:settings(p.theme,{...p.rules,...g.intent,plan:q.rules.plan})});
        editor(true);
      },t('Apply layout','应用布局')));
    },'edit-scene'));
    const coast=isCosmos(p.theme),performancePanel=el('details'),result=el('output','',{role:'status',id:'coast-result'});
    if(coast){
      const [x,z]=selectedCell;
      const district=p.rules.districts.find(d=>d.x===x&&d.z===z);
      const local=slider('district-density',t('District','街区')+' '+x+', '+z,district?.intensity??p.rules.industry,[0,1],intensity=>{
        const districts=state.p.rules.districts.filter(d=>d.x!==x||d.z!==z);
        if(state.p.atlas){
          edit(withAtlas(state.p,reviseAtlas(state.p.atlas,{kind:'zone',x,z,intensity})));editor(true);return;
        }
        districts.push({x,z,intensity});
        edit({...state.p,rules:settings(p.theme,{...state.p.rules,districts})});editor(true);
      });
      body.append(el('small',t('Select a surface to rezone its cell. The main bridge and shipping lane stay in place.',
        '点击地表可调整所在街区。保留主桥和水上航道。')),local);
      if(district)body.append(button(t('Restore local density','还原局部密度'),()=>{
        const districts=state.p.rules.districts.filter(d=>d.x!==x||d.z!==z);
        if(state.p.atlas)edit(withAtlas(state.p,reviseAtlas(state.p.atlas,{kind:'zone',x,z,clear:true})));
        else edit({...state.p,rules:{...state.p.rules,districts}});
        editor(true);
      },'clear-district'));
      if(!state.compare&&p.atlas){
        body.append(button(t('Develop a watershed','开发流域'),()=>{
          const atlas=state.p.atlas,prior=atlas.styles.find(s=>s.x===x&&s.z===z);
          edit(withAtlas(state.p,reviseAtlas(atlas,{kind:'style',x,z,radius:6,...prior,watershed:1,season:prior?.season??.65})));
          editor(true,true);
        },'develop-watershed'),el('small',t('Wind, runoff and slope reshape the banks and freight roads. Fine-tune development and season in the brush.',
          '风向、径流和坡度共同改变河岸与货运支路。可用笔刷调整开发强度和季节。')));
      }
      if(!state.compare)body.append(memoryPanel(state,x,z,edit,()=>editor(true,true),slider,openMemory));
      performancePanel.append(el('summary',t('Aircraft & turn limits','飞行器与转弯限制')),
        el('small',t('The route bends to fit the flight limits. Camera speed and body radius are separate preview controls.',
          '飞行约束改变航路形状。漫游速度及相机半径仅用于预览。')));
      body.append(performancePanel,button(t('Check flight path','检查飞行航路'),()=>{
        const {route,envelope}=surveyCoast(state.p);
        result.textContent=(route.clear?t('Static route clear','静态航路净空充足'):t('Clearance unconfirmed','净空未确认'))+
          ' · '+route.metres.toFixed(0)+' m · '+t('margin ≥ ','余量 ≥ ')+(Math.floor((route.margin-.0005)*100)/100).toFixed(2)+' m · '+
          t('normal acceleration ≤ ','法向加速度 ≤ ')+(Math.ceil(envelope.acceleration*100)/100).toFixed(2)+' m/s². '+
          t('Piloting and moving objects are outside this check.','不含实际驾驶与动态物体。');
      },'check-coast','primary'),result);
    }else if(isGeo(p.theme))body.append(el('small',t('The river cuts the terrain. Water has no collision.','水系切开河床，水面仅用于显示。')),
      button(t('River','查看河谷'),()=>runtime.pose('surface')),button(t('Cavern','进入洞厅'),()=>runtime.pose('lower')));
    else if(p.theme!=='luminous-subterra')body.append(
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
      if(k==='plan'||k==='paths'||k==='galleries'||k==='districts')continue;
      const panel=coast&&['designSpeed','hull','turnRadius','acceleration','reaction','maneuver','followHeight'].includes(k)?performancePanel:body;
      const range=coast?cosmosLimits[k]??looks[k]:limitsGeo[k]&&isGeo(p.theme)?limitsGeo[k]:limits[k]??looks[k];
      const label=coast&&k==='radius'?t('Camera radius · m','相机半径 · 米'):k==='settlement'&&isGeo(p.theme)?t('Town density','聚落密度'):t(...ruleNames[k]);
      panel.append(slider('gen-'+k,label,value,range,n=>{
        result.textContent='';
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
    menu.show(t('Genesis','生成规则'),body,'panel',replace);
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
    const stops=box('choices'),p=state.p,r=geometryRules(p.rules);
    function stop(id,label,position,target,mode='orbit'){
      stops.append(button(label,()=>{
        runtime.pose(mode,{mode,position,target,cut:42});menu.close();
      },'stop-'+id));
    }
    if(isCosmos(p.theme)){
      const path=cosmosPath(p.theme,p.seed,r);
      stop('channel',t('West lane','西侧航道'),[56,7,174],[56,6,70],'lower');
      stop('tram',t('Harbour tram','山海高架'),[-46,147,88],[-110,58,-145]);
      stop('reach',t('Outer reach','外海航段'),path(-2110),path(-2190),'flight');
    }else if(isGeo(p.theme)){
      const b=basin(p.theme,p.seed,r),x=b.bank(110,-380),z=b.town?550:110;
      stop('lake',t('Lake','湖盆'),[x+84,278,-140],[x,79,-386]);
      stop('mouth',t('Confluence','支流汇口'),[290,296,586],[110,75,423]);
      const c=b.cave(b.town?-845:-194,z);
      stop('deep',t('Lower stream','底层暗河'),[c.b,b.level(z,1)+15,z],[b.cave(c.b,z-80).b,b.level(z-80,1)+8,z-80],'lower');
      stop('shaft',t('Skylight','天井'),[c.a,b.level(z,0)+24,z+8],[c.a,b.sample(c.a,z).h+38,z],'lower');
      if(b.town){
        stop('portal',t('Tunnel','山口隧道'),[773,104,110],[939,103,110],'surface');
        stop('market',t('Market','广场'),[231,149,258],[340,103,161]);
      }
    }else{
      // Reuse actual sockets on legacy tiles without changing their meshes.
      for(const [k,label] of [[-6,t('Upstream','上游站')],[6,t('Downstream','下游站')]]){
        const tile=generateTile(p.theme,p.seed,0,k,r,p.generator.endsWith('@0.8.0')?'0.8.0':undefined);
        const anchor=tile.hints.find(h=>h.kind==='socket')??tile.hints[0];
        if(anchor){
          const {x,y,z}=anchor.position;
          stop('socket'+k,label,[x+52,y+43,z+86],[x,y,z]);
        }
      }
    }
    content.append(choices,stops,field(t('Resolution','分辨率'),quality));menu.show(t('View','观察方式'),content);
  }
  function inspect(){
    const body=box(),labels=[['Relations','关系'],['Render','渲染几何'],['Collision mesh','碰撞网格'],['Main routes','主航路'],['Tile bounds','区块边界'],['Underground hints','地下通道提示'],['Body radius','机体半径']];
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
    if(isCosmos(state.p.theme)){
      const point=runtime.selected?.point.toArray()??runtime.view().target;
      const a=state.p.atlas?atlasSurvey(state.p.atlas,point[0],point[2]):coastSurvey(state.p.theme,state.p.seed,point[0],point[2],geometryRules(state.p.rules));
      body.append(el('strong',t('Coastal survey','海岸勘测')),
        el('p',t('Runoff / sediment','径流 / 沉积')+' '+a.runoff.toFixed(2)+' / '+a.sediment.toFixed(2)),
        el('p',t('Port access / settlement pressure','靠港便利度 / 聚落压力')+' '+a.access.toFixed(2)+' / '+a.pressure.toFixed(2)),
        el('small',t('Trees / buildings / wet faces','树木 / 房屋 / 水下三角面')+' '+runtime.ecosystem.join(' / ')));
      if(a.basin){
        const {wind,discharge,rainfall,thermal,incision,deposition}=a.basin;
        body.append(el('small',(wind>0?t('West wind','西风'):t('East wind','东风'))+' · '+
          t('Rain / upstream flow','降水 / 上游汇流')+' '+rainfall.toFixed(2)+' / '+discharge.toFixed(2)),
          el('small',t('Slope exchange / incision / deposit · source terms','坡面交换 / 下切 / 沉积 · 原始项')+' '+
            [thermal,incision,deposition].map(v=>v.toFixed(2)).join(' / ')));
      }
    }
    if(isGeo(state.p.theme)){
      const p=runtime.selected?.point??Object.fromEntries(['x','y','z'].map((k,i)=>[k,runtime.view().target[i]]));
      const b=basin(state.p.theme,state.p.seed,geometryRules(state.p.rules)),a=b.sample(p.x,p.z);
      const catchment=watershed(state.p.theme,state.p.seed,b.r,p.x,p.z,14);
      const portion=Math.round(100*(1-catchment.areas.boundary/catchment.total));
      body.append(el('small',t('D8 runoff to mapped channels within 580 m square','580 米方区内 D8 汇入已知水系的面积占比')+' · '+portion+'%'));
      const kind={channel:t('Channel','主河'),lake:t('Lake','湖段'),tributary:t('Tributary','支流')};
      body.append(el('strong',t('Catchment','流域')+' · '+kind[a.flow.kind]),
        el('small',t('Height / stage','海拔 / 水位')+' '+a.h.toFixed(1)+' / '+a.flow.level.toFixed(1)+' m · '+
          t('Moisture / heat','湿度 / 温度')+' '+a.wet.toFixed(2)+' / '+a.heat.toFixed(2)),
        el('small',t('Trees / buildings / water cells','树木 / 房屋 / 涉水格')+' '+runtime.ecosystem.join(' / ')));
    }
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
