import {makeAtlas} from '../stream/memory.js';
import {isCosmos,cosmosThemes} from '../stream/cosmos.js';
import {createTerrainWorker} from './worker-url.js';
import {local as t,chinese} from './locale.js';
import {el,box,alertUser,safe,button,field,save} from './popover.js';
import {makeProject,makeAtlasProject,readProject,libraryKey,loadLibrary,writeLibrary} from '../src/project.js';
import {themes as original,geoThemes} from '../stream/index.js';
import {flightRegion} from '../src/flight-region.js';
import {readDiagnostic} from '../src/flight-diagnostic.js';

const themes=[...original,...geoThemes,...cosmosThemes];
const catalog={
  shipyard:['Shipwright Bay','造船湾',8131],strait:['Glass Strait','琉璃海峡',56791],
  highport:['Amber Heights','琥珀山港',66107],
  'celestial-archipelago':['Celestial Isles','天穹群岛',16838],
  'silk-expanse':['Silk Expanse','流光织野',507816],
  'luminous-subterra':['Luminous Subterra','琥珀天井',16838],
  snowmelt:['Snowmelt Reach','雪融长谷',66107],estuary:['Copper Quays','铜岸港',8131],
  topogenesis:['Switchyard','转辙场'],continuum:['Continuum','连续街区'],
  's-curve-study':['S-curve study','S 弯研究'],contact:['Contact deck','接触甲板'],
  district:['Relay District','接力街区'],canopy:['Canopy','林冠阅览室'],
  caldera:['Caldera','火山口'],lattice:['Lattice','格构中继站'],
  arcade:['Architectural Flight','建筑飞行'],island:['Floating Islands','浮空岛'],gate:['Motion Playground','运动场']
};
const nameOf=id=>catalog[id]?.[Number(chinese)]??id;
const fresh=(theme,seed,name)=>isCosmos(theme)?makeAtlasProject(makeAtlas(theme,seed),name):makeProject(theme,seed,name);
export const builtin=(theme,seed=catalog[theme][2])=>fresh(theme,seed,nameOf(theme));
export const urlFor=params=>'?'+new URLSearchParams({...params,lang:chinese?'zh':'en'});
export function track(search){
  if(location.protocol==='file:')history.replaceState(null,'','#'+search);
  else history.replaceState(null,'',search);
}
export function seedOf(value){
  if(!/^\d{1,10}$/.test(value)||Number(value)>4294967295)throw Error(t('Use a seed from 0 to 4294967295','种子范围为 0 至 4294967295'));
  return Number(value);
}
function exportProject(p){save('v2w-'+p.seed+'.json',JSON.stringify(p,null,2))}
export function setupLibrary(state,menu,openWorld){
  let entries=[],recovered=false,baseline;
  try{
    baseline=localStorage.getItem(libraryKey);
    const result=loadLibrary(localStorage);entries=result.entries;recovered=result.recovered;
    if(recovered)alertUser(t('Damaged library. Using the last readable snapshot.','世界库已损坏，已读取上次可用的快照。'));
  }catch{alertUser(t('Local storage unavailable. Export to a file.','无法使用本地存储，请导出文件。'))}
  function store(next){
    try{
      entries=writeLibrary(localStorage,next,baseline);
      baseline=localStorage.getItem(libraryKey);recovered=false;
    }catch(e){
      if(e.message==='LIBRARY_CONFLICT')throw Error(t('Another tab changed this library. Export your edits and reload.','其他页面已改动世界库。请导出修改，再刷新页面。'));
      if(e.message==='LIBRARY_DAMAGED')throw Error(t('Library unreadable. Export this project to a file.','世界库无法读取。请将工程导出到文件。'));
      throw e;
    }
  }
  function remember(project,thumbnail,star=false,id=crypto.randomUUID()){
    store([{project,thumbnail,id,star},...entries.filter(row=>row.id!==id)]);
    return id;
  }
  function active(){
    if(state.compare)throw Error(t('Return to the edited version first','请先返回编辑版本'));
    if(!state.runtime)return {...readProject(window.v2w.world),name:state.p.name};
    return readProject({...state.runtime.project,view:state.runtime.view()});
  }
  function saveCurrent(star=false,copy=false){
    if(state.runtime&&(state.runtime.stats.pending||state.runtime.stats.lastFailure))throw Error(t('Wait for the terrain to finish loading','请等待地形加载完成'));
    if(state.compare)throw Error(t('Return to the edited version first','请先返回编辑版本'));
    const p=active(),previous=entries.find(item=>item.id===state.id);
    if(copy)p.name=p.name.slice(0,108)+t(' copy',' 副本');
    const id=remember(p,state.runtime?.snapshot(250),star||!!previous?.star,copy?undefined:state.id);
    if(!copy){
      state.id=id;
      if(state.runtime)track(urlFor({world:p.theme,project:id}));
    }
    alertUser(t('Saved on this device','已保存到此设备'));
  }
  function start(p){
    let id;
    try{id=remember(p)}
    catch(e){
      if(!state.runtime||p.ir)throw e;
      alertUser(t('Temporary world. Storage unavailable or full. Export to keep this project.',
        '临时世界。本地存储不可用或已满，请导出工程以保留修改。'),9000);
    }
    openWorld(p,id);
  }
  function create(){
    const theme=el('select'),seed=el('input','',{type:'number',min:0,max:4294967295,value:crypto.getRandomValues(new Uint32Array(1))[0]});
    for(const id of themes)theme.add(new Option(nameOf(id),id));
    const name=el('input','',{maxLength:100,placeholder:t('Optional','选填')});
    menu.show(t('Create a world','创建世界'),box('content',field(t('Landscape','地貌'),theme),
      field(t('Seed','种子'),seed),field(t('Name','名称'),name),
      button(t('Generate','生成'),()=>start(fresh(theme.value,seedOf(seed.value),name.value.trim()||nameOf(theme.value))),'generate','primary')));
  }
  function importFile(){
    const input=el('input','',{type:'file',accept:'.json,application/json'});
    input.onchange=safe(async()=>{
      const file=input.files[0];if(!file)return;
      if(file.size>3000000)throw Error(t('Project exceeds 3 MB','工程超过 3 MB'));
      const text=await file.text();
      if(!input.isConnected||input.files[0]!==file)return;
      const inputData=JSON.parse(text);
      start(inputData?.format==='v2w-atlas/1'?makeAtlasProject(inputData,nameOf(inputData.theme)):readProject(inputData));
    });
    menu.show(t('Import','导入'),box('content',field(t('V2W project or WorldIR 1.0 / 2.0','V2W 工程或 WorldIR 1.0 / 2.0'),input),
      el('p',t('For a WorldIR with custom GLB files use the CLI preview.','含自定义 GLB 的 WorldIR 请用 CLI 预览。'))));
  }
  function manage(row){
    const {id,project:p,star,deleted}=row;
    const name=el('input','',{value:p.name,maxLength:120});
    const update=patch=>{
      store(entries.map(item=>item.id===id?{...item,...patch}:item));
      if(state.id===id){
        if(patch.project){
          state.p={...state.p,name:patch.project.name};
          state.runtime?.change(state.p);
        }
        if(patch.deleted){state.id=undefined;track(urlFor({world:state.p.theme,seed:state.p.seed}))}
      }
      menu.back();library(patch.deleted?4:1,true);
    };
    const body=box('content',el('p',p.generator+' · '+p.seed));
    if(deleted)body.append(button(t('Restore','恢复'),()=>update({deleted:false}),'restore'),
      button(t('Delete permanently','永久删除'),()=>{
        menu.show(t('Permanently delete this world?','永久删除这个世界？'),box('content',
          el('p',p.name),el('p',t('This removes it from Trash. Export a copy first if needed.','此操作会移出回收站，建议先导出备份。')),
          button(t('Export','导出'),()=>exportProject(p)),
          button(t('Delete permanently','永久删除'),()=>{
            store(entries.filter(item=>item.id!==id));menu.back();menu.back();library(4,true);
          },'confirm-purge')));
      },'purge'));
    else body.append(field(t('Name','名称'),name),box('bar',
      button(t('Rename','重命名'),()=>update({project:{...p,name:name.value.trim()}}),'rename'),
      button(star?t('Unfavorite','取消收藏'):t('Favorite','收藏'),()=>update({star:!star}),'favorite'),
      button(t('Duplicate','复制'),()=>{remember({...p,name:p.name.slice(0,108)+t(' copy',' 副本')},row.thumbnail);menu.back();library(1,true)},'duplicate'),
      button(t('Export','导出'),()=>exportProject(p)),
      button(t('Delete','删除'),()=>update({deleted:true}),'delete')));
    menu.show(p.name,body);
  }
  function library(tab=0,replace=false){
    const names=[t('Worlds','内置'),t('Saved','已保存'),t('Favorites','收藏'),t('Studies','历史'),t('Trash','回收站')];
    const nav=el('nav'),slots=box('slots');
    names.forEach((n,i)=>{
      const b=button(n,()=>library(i,true),'tab-'+i);
      if(i===tab)b.setAttribute('aria-current','page');
      nav.append(b);
    });
    function tile(id,label,seed,open,row){
      const thumbnail=row?.thumbnail??(!row&&catalog[id]?'./thumbs/'+id+'.jpg':null);
      const b=button('',open);
      if(thumbnail)b.append(el('img','',{src:thumbnail,alt:''}));
      b.append(el('strong',label),el('small',seed));
      const card=box('slot',b);
      if(row&&!row.deleted)card.append(button(t('Manage','管理'),()=>manage(row)));
      slots.append(card);
    }
    if(tab===0)for(const theme of themes)tile(theme,nameOf(theme),catalog[theme][2],()=>openWorld(builtin(theme)));
    else if(tab===3){
      for(const id of Object.keys(catalog).filter(name=>!themes.includes(name)))
        tile(id,nameOf(id),['arcade','island','gate'].includes(id)?'WorldIR 1.0':'WorldIR 2.0',()=>{location.assign(urlFor({world:id}))});
    }else for(const row of entries.filter(r=>tab===4?r.deleted:!r.deleted&&(tab!==2||r.star))){
      const p=row.project;
      tile(p.theme,p.name,p.seed,()=>row.deleted?manage(row):openWorld(p,row.id),row);
    }
    const bar=box('bar',button(t('New','新建'),create,'new-world','primary'),button(t('Import','导入'),importFile,'import'),
      button(t('Save current','保存当前'),()=>{saveCurrent();library(1,true)},'save-current'),
      button(t('From references','从素材生成'),async()=>{
        const {referencePanel}=await import('./references.js');referencePanel(menu,start);
      },'references'));
    const body=box('inventory',nav,slots.children.length?slots:el('p',t('No worlds here yet.','这里还没有世界。')),bar);
    if(recovered)body.append(el('p',t('Recovered a previous copy.','已从旧快照恢复。')));
    menu.show(t('World library','世界库'),body,'library',replace);
  }
  function exchange(){
    const body=box('choices',button(t('Save','保存'),()=>saveCurrent(),'save'),button(t('Save a copy','保存副本'),()=>saveCurrent(false,true)),
      button(t('Favorite','收藏'),()=>saveCurrent(true)),button(t('Export project','导出工程'),()=>exportProject(active()),'export'),
      button(t('Import','导入'),importFile),button(t('Save frame','保存画面'),()=>{
        el('a','',{download:'v2w-'+state.p.seed+'.png',href:window.v2w.snapshot()}).click();
      },'capture'));
    if(state.runtime)body.append(button(t('Near GLB','近景 GLB'),()=>{
      if(state.runtime.stats.pending)throw Error(t('Wait for terrain','请等待地形加载'));
      for(const id of ['use-region','use-transect']){
        const field=document.getElementById(id);
        if(field){field.checked=false;field.dispatchEvent(new Event('change'))}
      }
      save(state.p.theme+'-'+state.p.seed+'.glb',state.runtime.glb(),'model/gltf-binary');
    },'export-glb'));
    const content=box('content',body);
    if(state.runtime){
      const longRoute=el('input','',{type:'checkbox',id:'use-transect'});
      const feedback=el('p','',{role:'status'});
      const region=el('input','',{type:'checkbox',id:'use-region'});
      const supported=isCosmos(state.p.theme)||['estuary','snowmelt'].includes(state.p.theme);
      if(supported){
        body.append(button(t('Skimmer GLB','Skimmer 飞行区'),()=>{
          if(state.runtime.stats.pending||state.runtime.stats.lastFailure)throw Error(t('Check terrain coverage','请检查地形覆盖'));
          const p=active();
          save(p.theme+'-'+p.seed+'-flight.glb',flightRegion(p).bytes,'model/gltf-binary');
          region.checked=true;region.dispatchEvent(new Event('change'));
        },'export-region','primary'));
        content.append(el('p',t('Import the static 660 m square in Skimmer’s local library with its original entry. Return the flight report here.','在 Skimmer 本地世界库载入 660 米见方的静态飞行区，保留原入口。将飞行报告带回此处。')),
          field(t('Match report to Skimmer GLB','按 Skimmer 飞行区核对报告'),region));
      }else content.append(el('small',t('Use a coastal or watershed world to export a Skimmer region.','海岸及流域世界支持导出 Skimmer 飞行区。')));
      let exporting=false;
      async function flightFile(){
        if(region.checked)return flightRegion(active()).bytes;
        if(!longRoute.checked)return state.runtime.glb();
        if(exporting)throw Error(t('Export already running','已在导出'));
        const p=active();
        const worker=createTerrainWorker();
        exporting=true;
        try{
          let timer;
          try{return await new Promise((resolve,reject)=>{
            timer=setTimeout(()=>reject(Error(t('Export timed out','导出超时'))),30000);
            worker.onmessageerror=()=>reject(Error(t('Invalid worker reply','导出线程响应无效')));
            worker.onerror=()=>reject(Error(t('Export worker failed','导出线程异常')));
            worker.onmessage=({data})=>{
              if(data.error)reject(Error(data.error));
              else if(data.bytes)resolve(data.bytes);
              else feedback.textContent=data.done+' / '+data.total;
            };
            worker.postMessage({transect:p});
          })}finally{clearTimeout(timer)}
        }finally{worker.terminate();feedback.textContent='';exporting=false}
      }
      if(themes.slice(0,2).includes(state.p.theme)){
        const line=button(t('Valley GLB · 10.8 km','河谷 GLB · 10.8 公里'),async()=>{
          longRoute.checked=true;longRoute.dispatchEvent(new Event('change'));
          const name=state.p.theme+'-'+state.p.seed+'-valley.glb';
          const bytes=await flightFile();
          if(line.isConnected)save(name,bytes,'model/gltf-binary');
        },'export-transect');
        body.append(line);
        content.append(feedback,field(t('Read a valley flight report','按长河谷区域核对报告'),longRoute));
      }
      const report=el('input','',{type:'file',id:'stream-report',accept:'.json'});
      const result=el('p','',{id:'stream-result'});
      report.onchange=safe(async()=>{
        const file=report.files[0];if(!file)return;
        result.textContent='';
        if(file.size>8*1024*1024||state.runtime.stats.pending)throw Error(t('Check file size and terrain coverage','请检查文件大小和区块加载进度'));
        const project=state.runtime.project,kind=[region.checked,longRoute.checked].join();
        const bytes=await flightFile();
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
        const r=readDiagnostic(JSON.parse(await file.text()),digest,bytes.length);
        if(!report.isConnected||file!==report.files[0]||project!==state.runtime.project||
          kind!==[region.checked,longRoute.checked].join())return;
        result.textContent=r.outcome+' · '+r.impacts+t(' impacts · ',' 次撞击 · ')+r.longestContinuousMeters.toFixed(1)+t(' m glide',' 米连续滑行')+(r.truncated?t(' · first two minutes',' · 仅前两分钟'):'');
      });
      region.onchange=longRoute.onchange=()=>{result.textContent='';report.value=''};
      content.append(field(t('Skimmer report for the selected GLB','所选 GLB 的 Skimmer 报告'),report),result);
    }
    menu.show(t('Save & export','保存与导出'),content);
  }
  return {library,exchange,saveCurrent,find:id=>entries.find(r=>r.id===id&&!r.deleted)};
}
