import {repairedTidalTile} from '../stream/repair-tile.js';
import {tidalTile} from '../stream/tidal.js';
import {local as t} from './locale.js';
import {el,box,button,field,save} from './popover.js';
import {experiment} from './experiment.js';

// Compare the actual projected triangles of the named owner. Avoid drawing
// a fitted opening from the solver's offsets, which would hide a bad patch.
function projection(plan,contact){
  const {theme,seed,opening}=plan;
  const cell=Number(contact.feature.split('.')[3]);
  const before=tidalTile(theme,seed,0,cell,false,opening);
  const after=repairedTidalTile(theme,seed,0,cell,false,plan);
  const canvas=el('canvas','',{width:568,height:320,id:'rib-profile'});
  const ctx=canvas.getContext('2d'),{intended,actual}=contact;
  function draw(tile,label){
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#101e2a';ctx.fillRect(0,0,568,320);
    ctx.fillStyle='#fbf7e4';ctx.font='bold 24px system-ui';ctx.fillText(label,14,32);
    ctx.translate(284,160);ctx.scale(13,-13);ctx.translate(-intended.x,-intended.y);
    ctx.lineWidth=.08;ctx.strokeStyle='#abc9d6';ctx.fillStyle='#4e717f';
    const span=tile.spans.find(row=>row.id===contact.feature),p=tile.positions;
    for(let k=span.first*3;k<span.end*3;k+=9){
      ctx.beginPath();ctx.moveTo(p[k],p[k+1]);ctx.lineTo(p[k+3],p[k+4]);ctx.lineTo(p[k+6],p[k+7]);
      ctx.closePath();ctx.fill();ctx.stroke();
    }
    for(const [point,r,tint] of [[actual,3.2,'#6bffe1'],[intended,contact.envelope==='shield'?3.26:3.2,'#ffad5a']]){
      ctx.strokeStyle=tint;
      ctx.lineWidth=.2;ctx.beginPath();ctx.arc(point.x,point.y,r,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle=tint;ctx.beginPath();ctx.arc(point.x,point.y,.17,0,Math.PI*2);ctx.fill();
    }
  }
  const original=t('Original','原始'),candidate=t('Candidate','候选');
  draw(after,candidate);
  return box('content',canvas,box('bar',
    button(original,()=>draw(before,original),'original-rib'),button(candidate,()=>draw(after,candidate),'candidate-rib')));
}

export function repairPanel(menu){
  const files=el('input','',{id:'repair-files',type:'file',accept:'.json,application/json',multiple:true});
  const steer=el('input','',{id:'repair-steering',type:'number',step:.1,min:0,max:2,value:0});
  const margin=el('input','',{id:'repair-margin',type:'number',step:.005,min:.005,max:.5,value:.02});
  const panel=box('content'),status=el('output','',{id:'repair-status',role:'status'});
  const reset=()=>{panel.replaceChildren();status.textContent=''};
  files.onchange=margin.oninput=steer.oninput=reset;
  const run=button(t('Solve & replay','求解并重放'),async()=>{
    reset();
    const batch=Array.from(files.files),options={steering:steer.valueAsNumber,margin:margin.valueAsNumber};
    if(!batch.length||batch.length>6||batch.some(f=>f.size>3e6))throw Error(t('Choose 1–6 JSON logs, up to 3 MB each.','请选择 1 至 6 条 JSON 航迹，每条至多 3 MB。'));
    status.textContent=t('Reading flights…','正在载入航迹…');
    const matches=()=>batch.length===files.files.length&&batch.every((f,i)=>f===files.files[i])&&
      options.steering===steer.valueAsNumber&&options.margin===margin.valueAsNumber;
    let result;
    try{
      const traces=await Promise.all(batch.map(async f=>JSON.parse(await f.text())));
      if(!run.isConnected||!matches())return;
      status.textContent=t('Checking contact and replaying chords…','正在核对接触并重放轨迹…');
      result=await experiment(run,{kind:'tidal',traces,options});
    }finally{if(matches())status.textContent=''}
    if(!result||!matches())return;
    status.textContent=result.status+' · '+(result.reason??result.checked+t(' checks',' 次复核'));
    panel.append(button(t('Export analysis','导出分析'),()=>save('tidal-analysis.json',JSON.stringify(result)),'save-repair-study'));
    if(!result.repair)return;
    const plan=result.repair;
    const first=result.contacts.find(c=>c.feature);
    if(first){
      const list=el('select','',{id:'contact-number'}),display=box('content');
      for(const [i,c] of result.contacts.entries()){
        if(c.feature)list.add(new Option('#'+(c.run+1)+' · '+c.tick+' t · '+c.envelope,i));
      }
      function refresh(){
        const c=result.contacts[Number(list.value)];
        display.replaceChildren(el('small',c.feature),projection(plan,c));
      }
      list.onchange=refresh;refresh();
      panel.append(field(t('Recorded impact','碰撞记录'),list),display,
        el('small',t('XY projection · orange intent, green outcome. The depth axis is omitted.','XY 投影 · 橙色为意图，绿色为实测结果。图中省略深度轴。')));
    }
    for(const e of plan.edits){
      const tag=e.side===1?t('Right','右侧'):t('Left','左侧');
      panel.append(el('p',tag+' · ('+e.cell+', '+e.rib+') · Δx '+e.shift.toFixed(3)+' m · Δy '+e.lift.toFixed(3)+' m'));
    }
    if(result.status==='REPAIRED')panel.append(button(t('Export local repair','导出局部修订'),()=>{
      save('tidal-repair-'+plan.seed+'.json',JSON.stringify(plan));
    },'save-repair','primary'));
    if(result.status==='GUIDANCE')panel.append(el('p',t('This candidate needs a change of course. Only the study is available.','此候选需要修改轨迹，仅可导出研究记录。')));
  },'solve-repair','primary');
  menu.show(t('Tidal replay','潮汐重放'),box('content',
    el('small',t('Choose 1–6 complete Tidal 0.13 logs with the same seed, theme and opening. Replay is local. The open project stays unchanged.',
      '选择 1 至 6 条主题、种子和开口一致的潮汐 0.13 完整航迹。本地执行重放，保留当前工程。')),
    files,field(t('Extra clearance · m','附加余量 · 米'),margin),
    field(t('Allowed track offset · m','允许航迹偏移 · 米'),steer),
    el('small',t('Leave at zero for a world-only retry. Choose the original recipe in Skimmer to undo. Test again after importing.',
      '偏移设为零可仅修订世界。在 Skimmer 中选择原始配方即可撤销。导入后请重新试飞。')),run,status,panel));
}
