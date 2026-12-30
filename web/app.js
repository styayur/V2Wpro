import {repairPanel} from './repair.js';
import {isCosmos} from '../stream/cosmos.js';
import {streamView} from './stream-view.js';
import {legacy} from './legacy.js';
import {local as t,chinese,localizeControls,switchLocale} from './locale.js';
import {$,el,box,error,safe,button,popover} from './popover.js';

import {isStreamTheme,themes,isGeo} from '../stream/index.js';
import pkg from '../package.json' with {type:'json'};
import {setupLibrary,urlFor,builtin,seedOf,track} from './library.js';
import {description,editing} from './editor.js';

const query=new URLSearchParams(location.protocol==='file:'&&location.hash.startsWith('#?')?location.hash.slice(1):location.search),canvas=$('world-view'),archive=$('archive');
const state={},menu=popover(canvas,()=>{state.runtime?.clearKeys();window.v2w?.keys?.clear()});
menu.onLeave=()=>{if(state.compare){state.compare=false;state.runtime.change(state.p)}};
const {library,exchange,saveCurrent,find}=setupLibrary(state,menu,openWorld);
function stop(){
  state.runtime?.clearKeys();window.v2w?.keys?.clear();
}
function setCurrent(p,id){
  Object.assign(state,{p,origin:p,id,compare:false,undo:[],redo:[]});
}
function openWorld(p,id){
  menu.close();
  const search=urlFor({world:p.theme,...(id?{project:id}:{seed:p.seed})});
  if(p.ir||!state.runtime){location.assign(search);return}
  setCurrent(p,id);state.runtime.change(p,true);
  track(search);canvas.focus();
}
function help(){
  const body=box('reader',description(state));
  for(const [heading,paragraph] of [
    [t('1. Explore','1. 探索'),t('Drag to orbit and pinch or scroll to zoom. Click a surface or long press to open its actions. B opens the library. E opens actions. I explains your selection. Esc goes back.','拖动环绕，双指或滚轮缩放。点击表面或长按打开对象操作。B 世界库，E 操作，I 查看当前说明，Esc 返回。')],
    [t('2. Travel','2. 漫游'),state.runtime?t('E → View → Fly starts at the shared flight entry. Drag to look. Use WASD to travel, ↑ ↓ to climb, R/F to pitch and Space to accelerate. Hold the on-screen arrows on touch devices. Use Underpass to reach a reef or vault, then Section to cut the same terrain.','E → 观察方式 → 第一人称从共同入口出发。拖动环视，WASD 移动，上下键升降，R/F 俯仰，空格加速。触屏可按住方向按钮。选择地下到达礁谷或洞厅，再用剖视切开同一地形。'):t('Hold I/K to pitch in spatial studies. Tap I for this guide. Open Research for motion predictions, source rules and exports.','在空间研究中按住 I/K 俯仰，轻按 I 阅读。打开研究面板查看运动预测、来源规则及导出。')],
    [t('3. Create','3. 创作'),t('Use B to start from a seed, WorldIR or local reference. Under Genesis change one rule and compare Before and After. Save locally or export a project. Changing seed or geometry regenerates tiles. Water is visual, collision uses the solid bed. Under View choose Auto, Full or Economy. Use Inspector to retry failed terrain.','按 B 从种子、WorldIR 或本地素材开始。打开 Genesis 修改规则并比较前后效果。可本地保存或导出工程。种子和几何修改会重建区块。水面只做渲染，水底参与碰撞。观察方式里可切换自动、全分辨率和节能画质。地形失败时请在检查器里重试。')],
    [t('4. Survey','4. 地貌与素材'),t('In B choose Snowmelt Reach or Copper Quays. View offers field stops. Inspector reports local drainage and the camera margin. From references accepts a spatial layout. Edit anchors in Genesis, then compare and save. The river is visual and the bed is solid.',
      'B 中打开雪融长谷或铜岸港。观察方式可选地貌站点，检查器显示局部汇水与相机净空。从素材生成时可提取空间布局。进入生成规则修订锚点、对照并保存。河面仅显示，河床参与碰撞。')],
    [t('5. Fly the coast','5. 海岸飞行'),t('Open Shipwright Bay, Glass Strait or Amber Heights from B. Click a district and choose Genesis to zone it locally. Survey a route, set flight limits, then use Save & export for a Skimmer GLB. The west lane carries ships in the game.','从 B 进入造船湾、琉璃海峡或琥珀山港。点击街区后在生成规则中调整局部密度。设置飞行限制，检查航路后在保存与导出中生成 Skimmer 飞行区。西侧航道供游戏船只通行。')],
    [t('6. Remember','6. 世界记忆'),t('In Genesis, paint a district with World memory & style. Move a slider and apply the brush. Save locally or export an atlas for Skimmer. In Flight studies, compare an immediate crossing with a later start, or explore three courses. Tidal replay accepts the original Skimmer 0.13 flights.','在生成规则中的世界记忆与风格面板，调整属性并应用笔刷。可本地保存或导出世界记忆给 Skimmer。飞行实验可比较不同出发时间或探索三轮新航路。潮汐重放接受原版 Skimmer 0.13 航迹。')],
    [t('Evidence','证据'),t('Overview frames a region of the open world. Distant forms are visual proxies. A generated scene is an interpretation of the evidence. Test an exported GLB in Skimmer before using it for flight.','俯瞰展示开放世界的局部区域。远景是显示代理。参考生成只表达素材的近似解释。正式飞行前请在 Skimmer 中测试导出的 GLB。')]
  ])body.append(el('h3',heading),el('p',paragraph));
  body.append(el('h3','V2Wpro '+pkg.version+' · Mnemosyne'),el('p',t('A procedural world workshop by styayur. Interaction informed by Pearlite727. Three.js · MIT.','styayur 的程序化世界创作沙盒。交互参考珠熹727。Three.js · MIT。')));
  const bar=box('bar',button(chinese?'English':'简体中文',()=>{
    if(!state.runtime){query.set('lang',chinese?'en':'zh');location.assign('?'+query);return}
    const useLocalizedName=!state.id&&state.p.name===builtin(state.p.theme).name;
    switchLocale();
    if(useLocalizedName){state.p={...state.p,name:builtin(state.p.theme).name};state.runtime.change(state.p)}
    quick();menu.close();
    for(const [i,b] of [...$('pilot').children].entries())b.setAttribute('aria-label',pilotLabels()[i][2]);
    track(urlFor({world:state.p.theme,...(state.id?{project:state.id}:{seed:state.p.seed})}));
  },'language'));
  for(const [label,url] of [['GitHub','https://github.com/styayur/V2Wpro'],['Pearlite727','https://github.com/styayur/pearlite727'],[t('Flight guide','飞行研究教程'),'./guide.html'+(chinese?'#zh':'#en')],['SDK · MIT','./LICENSE'],['AGPL-3.0-only','./APPLICATION-LICENSE.txt'],[t('Source','源码'),'https://github.com/styayur/V2Wpro/archive/'+__V2W_SOURCE__+'.zip']])
    bar.append(el('a',label,{href:url,target:'_blank',rel:'noopener noreferrer'}));
  body.append(bar);menu.show(t('Field manual','世界手册'),body,'manual');
}
function actions(x=innerWidth/2,y=innerHeight/2){
  menu.start(x+9,y-10);
  const {runtime}=state;
  const content=box('choices',button(t('Save & export','保存与导出'),exchange,'exchange'));
  if(runtime){
    const {editor,cameraMenu,inspect}=editing(state,menu,saveCurrent);
    content.append(button(t('Tidal replay','潮汐重放'),()=>repairPanel(menu),'tidal-replay'));
    content.append(button(t('Genesis','生成规则'),()=>editor(),'genesis'),button(t('View','观察方式'),cameraMenu,'views'),
      button(t('Inspector','检查器'),inspect,'inspector'),button(t('Reset view','重置视角'),()=>{runtime.pose('orbit');menu.close()}));
  }else content.append(button(t('Research','研究面板'),()=>{
    archive.hidden=false;menu.show(t('Research','研究面板'),archive,'archive');
  },'research'),button(t('Restart','重新开始'),()=>{$('reset').click();menu.close()}));
  if(runtime?.selected)content.append(button(t('Focus here','对象特写'),()=>{runtime.pose('detail');menu.close()}));
  if(document.fullscreenEnabled&&document.documentElement.requestFullscreen){
    content.append(button(document.fullscreenElement?t('Exit fullscreen','退出全屏'):t('Fullscreen','全屏'),async()=>{
      // Keep the request inside this explicit user gesture. Never re-enter on resize.
      const operation=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
      menu.close();
      try{await operation}catch{throw Error(t('Browser fullscreen unavailable. The canvas still fills this tab.','浏览器不允许全屏，画布仍会铺满当前标签页。'))}
    },'fullscreen'));
  }
  menu.show('',content,'context');
}
function quick(){

  for(const [id,label,fn] of [
    ['browse',t('World library','世界库'),()=>{menu.start();library()}],
    ['actions',t('Actions','操作'),()=>actions(innerWidth-260,70)],
    ['info',t('Manual','手册'),()=>{menu.start();help()}]
  ]){
    const b=$(id);b.setAttribute('aria-label',label);b.title=label;b.onclick=safe(fn);
  }
  canvas.setAttribute('aria-label',t('3D world. B library, E actions, I manual.','三维世界。B 世界库，E 操作，I 手册。'));
  document.title='V2Wpro · '+t('Mnemosyne','世界记忆');
}
function pilotLabels(){
  return [['KeyW','↑',t('Forward','前进')],['KeyS','↓',t('Back','后退')],['KeyA','←',t('Left','左移')],
    ['KeyD','→',t('Right','右移')],['ArrowUp','＋',t('Rise','上升')],['ArrowDown','−',t('Lower','下降')]];
}
// Chromium can suppress the compatibility click immediately after a pinch
// and viewport resize. Complete a single, stationary touch on its own button.
// Native click remains responsible for keyboard, mouse and assistive input.
function quickTouch(button){
  let start;
  button.addEventListener('touchstart',e=>{
    start=e.touches.length===1?e.touches[0]:null;
  },{passive:true});
  button.addEventListener('touchmove',e=>{
    const p=e.touches[0];
    if(e.touches.length!==1||!start||Math.hypot(p.clientX-start.clientX,p.clientY-start.clientY)>8)start=null;
  },{passive:true});
  button.addEventListener('touchcancel',()=>{start=null});
  button.addEventListener('touchend',e=>{
    if(!e.cancelable)return;
    e.preventDefault();
    const p=e.changedTouches[0],initial=start;
    start=null;
    if(initial&&p.identifier===initial.identifier&&!e.touches.length&&
      Math.hypot(p.clientX-initial.clientX,p.clientY-initial.clientY)<=8&&
      button.contains(document.elementFromPoint(p.clientX,p.clientY)))button.click();
  },{passive:false});
}
function controls(){
  quick();
  for(const b of document.querySelectorAll('#quick button'))quickTouch(b);
  const {runtime}=state,coarse=matchMedia('(pointer:coarse)').matches;
  const pilot=$('pilot');
  for(const [code,label,description] of pilotLabels()){
    const b=el('button',label);b.setAttribute('aria-label',description);
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);window.v2w.press(code)};
    b.onlostpointercapture=()=>window.v2w.keys.delete(code);pilot.append(b);
  }
  if(!runtime)pilot.hidden=!coarse;
  let gesture,timer,pressI;
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    if(menu.open){stop();menu.close();return}
    $('hint').hidden=true;canvas.focus();
    if(!e.isPrimary){gesture=null;clearTimeout(timer);return}
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
    if(e.pointerType==='touch')timer=setTimeout(()=>{if(gesture)context(e)},490);
  });
  canvas.addEventListener('pointermove',e=>{
    if(gesture&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>6){gesture=null;clearTimeout(timer)}
  });
  function context(e){
    clearTimeout(timer);gesture=null;e.preventDefault();runtime?.pick(e.clientX,e.clientY);actions(e.clientX,e.clientY);
  }
  canvas.addEventListener('pointerup',e=>{if(gesture?.id===e.pointerId&&runtime)context(e)});
  canvas.addEventListener('pointercancel',()=>{gesture=null;clearTimeout(timer)});
  canvas.oncontextmenu=e=>{
    if(e.pointerType==='touch'){e.preventDefault();return}
    context(e);
  };
  window.addEventListener('blur',()=>{gesture=null;clearTimeout(timer)});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
    if(e.key==='Escape'){
      if(document.fullscreenElement)return;
      e.preventDefault();stop();
      if(menu.open)menu.back();else if(runtime)runtime.pose('orbit');
      return;
    }
    if(e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
    if(!runtime&&e.code==='KeyI'&&!menu.open){
      if(!e.repeat&&!window.v2w.keys.size)pressI=performance.now();return;
    }
    if(e.code!=='KeyI')pressI=undefined;
    if(['KeyB','KeyI','KeyE'].includes(e.code)){
      e.preventDefault();if(e.repeat)return;
      if(e.code==='KeyI'){if(menu.kind==='manual')menu.back();else help()}
      if(e.code==='KeyB'){if(menu.kind==='library')menu.close();else{menu.start();library()}}
      if(e.code==='KeyE')menu.open?menu.back():actions();
      return;
    }
    if(menu.open&&menu.kind!=='archive')return;
    if(runtime&&['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyR','KeyF'].includes(e.code)){
      if(e.code==='Space'&&e.target.closest('button'))return;
      e.preventDefault();runtime.press(e.code);
    }
  },true);
  window.addEventListener('keyup',e=>{
    runtime?.keys.delete(e.code);
    if(e.code==='KeyI'&&pressI!==undefined){
      if(performance.now()-pressI<200&&!menu.open)help();
      pressI=undefined;
    }
  });
  addEventListener('blur',stop);
  addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  try{
    if(!localStorage.getItem('v2w.toposemantics.intro')){
      $('hint').textContent=coarse?t('Drag to orbit · Pinch to zoom','拖动环绕 · 双指缩放'):t('Drag to explore · B Library · E Actions · i Manual','拖动探索 · B 世界库 · E 操作 · i 手册');
      localStorage.setItem('v2w.toposemantics.intro','1');
    }
  }catch{}
}
async function start(){
  localizeControls();
  if(!chinese)document.documentElement.lang='en';
  const theme=query.get('world')??themes[0],row=find(query.get('project'));
  if(query.has('project')&&!row)throw Error(t('Local project unavailable. Check Trash or import a backup.','本地工程不可用，请检查回收站或导入备份。'));
  if(row&&theme!==row.project.theme)throw Error(t('Library identity mismatch','工程身份不一致'));
  if(!isStreamTheme(theme)&&!isGeo(theme)&&!isCosmos(theme)){
    await legacy(row?.project.ir);
    const w=window.v2w.world;
    setCurrent(row?.project??{name:w.name,theme,seed:w.seed,generator:'WorldIR/'+w.version},row?.id);
  }else{
    const seed=query.has('seed')?seedOf(query.get('seed')):undefined;
    setCurrent(row?.project??builtin(theme,seed),row?.id);
    state.runtime=streamView(canvas,{
      observe(p){if(!state.compare)state.p=p},
      progress(count,total,rebuilding){$('progress').textContent=count&&rebuilding?t('Generating ','生成中 ')+Math.max(0,total-count)+' / '+total:''},
      mode(value){$('pilot').hidden=!matchMedia('(pointer:coarse)').matches||!['flight','lower','surface'].includes(value)},error
    });
    window.v2w=state.runtime;state.runtime.start(state.p);
  }
  controls();
}
start().catch(err=>{
  $('progress').textContent='';
  error(err);$('browse').onclick=()=>location.replace(location.protocol==='file:'?'./Open.html':'./');$('actions').hidden=$('info').hidden=true;
  $('browse').textContent='↺';
});
