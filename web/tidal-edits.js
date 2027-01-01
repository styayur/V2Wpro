import {parseTidalRepair,repairedTidalTile} from '../stream/repair-tile.js';
import {tidalTile,tidalSpawn} from '../stream/tidal.js';
import {exportTiles} from '../src/landscape.js';
import {local as t} from './locale.js';
import {el,box,button,save} from './popover.js';

// A Tidal document owns the historical generator. Never write a Tidal patch
// into the unrelated geography project behind the replay panel.
const key='v2w.tidal.history.1',capacity=8;
export function readHistory(raw){
  if(raw===null)return {steps:[],at:0};
  if(typeof raw!=='string'||raw.length>40000)throw Error('Invalid Tidal history');
  const {steps,at}=JSON.parse(raw);
  if(!Array.isArray(steps)||steps.length>capacity||!Number.isInteger(at)||at<0||at>steps.length)
    throw Error('Invalid Tidal cursor');
  return {at,steps:steps.map(d=>{
    const plan=parseTidalRepair(d,d?.theme,d?.seed);
    if(!plan)throw Error('Invalid Tidal plan');
    return plan;
  })};
}
function tile(plan,x,z,useEdits){
  return useEdits?repairedTidalTile(plan.theme,plan.seed,x,z,false,plan)
    :tidalTile(plan.theme,plan.seed,x,z,false,plan.opening);
}
export function tidalSnapshot(plan,useEdits){
  const {seed,theme,opening,edits}=plan,tiles=[];
  const {x,y,z}=tidalSpawn(theme,seed).position;
  // Static coverage from the spawn to the modified arches, with one
  // neighbouring row either side. Moving decks need the live recipe.
  const cells=edits.map(e=>e.cell);
  for(let row=Math.min(0,...cells)-1;row<=Math.max(0,...cells)+1;row++)
    for(const column of [-1,0,1])tiles.push(tile(plan,column,row,useEdits));
  const project={generator:useEdits?'v2w-tidal/1@0.15.0':'v2w-tidal/1@0.13.0',seed,theme,rules:{opening,edits:useEdits?edits:[]}};
  return exportTiles(tiles,project,{version:1,position:[x,y,z],toward:[x,y,z-60]});
}

// Inspect the rebuilt loft from above. The original footprint is a dotted
// reference, the active one is solid. Keep the actual full-detail triangles.
function footprint(plan,cell,active){
  const before=tile(plan,0,cell,false),after=active?tile(plan,0,cell,true):before;
  const sheet=el('canvas','',{id:'active-rib',width:568,height:300});
  sheet.style.width='100%';
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='#0c2030';ctx.fillRect(0,0,568,300);
  const spans=before.spans.filter(span=>span.id.includes('.tidal.'));
  let loX=Infinity,loZ=Infinity,hiX=-Infinity,hiZ=-Infinity;
  for(const {first,end} of spans)for(const mesh of [before,after]){
    const p=mesh.positions;
    for(let k=first*3;k<end*3;k+=3){
      loX=Math.min(loX,p[k]);hiX=Math.max(hiX,p[k]);
      loZ=Math.min(loZ,p[k+2]);hiZ=Math.max(hiZ,p[k+2]);
    }
  }
  const scale=Math.min(530/(hiX-loX),214/(hiZ-loZ));
  ctx.save();ctx.translate(284,150);ctx.scale(scale,scale);ctx.translate(-(loX+hiX)/2,-(loZ+hiZ)/2);
  for(const span of spans){
    const changed=plan.edits.some(e=>span.id.endsWith('.tidal.'+[cell,e.side,e.rib].join('.')));
    const draw=(t,color,outline)=>{
      ctx.strokeStyle=color;ctx.lineWidth=outline?.29:.23;
      ctx.setLineDash(outline?[.8,.8]:[]);
      const p=t.positions;
      for(let k=span.first*3;k<span.end*3;k+=9){
        ctx.beginPath();ctx.moveTo(p[k],p[k+2]);ctx.lineTo(p[k+3],p[k+5]);ctx.lineTo(p[k+6],p[k+8]);
        ctx.closePath();ctx.stroke();
      }
    };
    if(active&&changed)draw(before,'#f4aa72',true);
    draw(after,changed?'#83f4cf':'#527681',false);
  }
  ctx.restore();ctx.font='20px system-ui';ctx.fillStyle='#fbf7e4';
  ctx.fillText(t('Top view','俯视')+' · (0, '+cell+')',16,26);
  ctx.fillText('10 m',16,279);ctx.fillRect(16,285,scale*10,2);
  return sheet;
}

export function tidalEdits(){
  const body=box('content');
  let stored,doc;
  try{
    stored=localStorage.getItem(key);doc=readHistory(stored);
  }catch{
    body.append(el('small',t('History unavailable. You can still export the candidate.','无法读取历史，仍可导出候选。')));
    return {body};
  }
  function persist(next){
    if(localStorage.getItem(key)!==stored)throw Error(t('History changed. Reopen Tidal replay.','历史已改变，请重新打开潮汐重放。'));
    const raw=JSON.stringify(next),parsed=readHistory(raw);
    localStorage.setItem(key,raw);
    stored=raw;doc=parsed;render();
  }
  function render(){
    const {steps,at}=doc;
    body.replaceChildren();
    if(!steps.length)return;
    const plan=steps[Math.max(0,at-1)],active=at>0;
    const undo=button(t('Undo','撤销'),()=>persist({steps,at:at-1}),'undo-repair');
    const redo=button(t('Redo','重做'),()=>persist({steps,at:at+1}),'redo-repair');
    undo.disabled=!active;redo.disabled=at===steps.length;
    const display=box(),select=el('select','',{id:'edited-cell'});
    for(const cell of new Set(plan.edits.map(e=>e.cell)))
      select.add(new Option(t('Tile','区块')+' · 0, '+cell,String(cell)));
    select.onchange=()=>display.replaceChildren(footprint(plan,Number(select.value),active));
    select.onchange();
    body.append(el('output',(active?t('Applied','已应用'):t('Original','原始'))+' · '+plan.theme+' '+plan.seed+
      ' · '+at+'/'+steps.length,{id:'active-repair'}),box('bar',undo,redo),select,display,
      el('small',t('Solid mint marks the current rib. Orange traces its original footprint. The GLB snapshot omits moving decks.',
      '薄荷色为当前拱肋，橙色为原始轮廓。静态 GLB 不含移动甲板。')));
    if(active)body.append(button(t('Save applied repair','保存已应用修订'),()=>{
      save('tidal-repair-'+plan.seed+'.json',JSON.stringify(plan));
    },'save-active-repair'));
    body.append(button(t('Export static corridor GLB','导出静态航廊 GLB'),()=>{
      save('tidal-'+plan.seed+'-'+at+'.glb',tidalSnapshot(plan,active),'model/gltf-binary');
    },'save-active-glb'));
  }
  render();
  return {body,apply(plan){
    const steps=[...doc.steps.slice(0,doc.at),plan].slice(-capacity);
    persist({steps,at:steps.length});
    body.scrollIntoView({block:'nearest'});
  }};
}
