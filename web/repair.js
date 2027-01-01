import {Triangle,Vector3} from 'three';
import {size} from '../stream/field.js';
import {repairedTidalTile} from '../stream/repair-tile.js';
import {tidalTile} from '../stream/tidal.js';
import {local as t} from './locale.js';
import {el,box,button,field,save} from './popover.js';
import {experiment} from './experiment.js';
import {tidalEdits} from './tidal-edits.js';

// Slice through both endpoints and the closest point of the original rib.
// Projecting a whole bent loft onto XY can obscure a real opening at depth.
// The clearance readout uses all triangles in 3D, independent of this cut.
function projection(plan,contact){
  const {theme,seed,opening}=plan;
  const cell=Number(contact.feature.split('.')[3]);
  const before=tidalTile(theme,seed,0,cell,false,opening);
  const after=repairedTidalTile(theme,seed,0,cell,false,plan);
  const canvas=el('canvas','',{width:568,height:320,id:'rib-profile'});
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const {intended,actual}=contact;
  const origin=new Vector3(intended.x,intended.y,intended.z-cell*size);
  const shift=new Vector3().copy(actual).sub(intended);
  const zero=new Vector3();
  function profile(tile){
    const span=tile.spans.find(row=>row.id===contact.feature);
    const closest=new Vector3(),point=new Vector3(),triangles=[];
    let distance=Infinity;
    for(let k=span.first*3;k<span.end*3;k+=9){
      const vertices=[0,3,6].map(d=>new Vector3().fromArray(tile.positions,k+d).sub(origin));
      triangles.push(vertices);
      new Triangle(...vertices).closestPointToPoint(zero,point);
      if(point.length()<distance){distance=point.length();closest.copy(point)}
    }
    return {triangles,closest,distance};
  }
  const left=profile(before),right=profile(after);
  const u=left.distance>1e-8?left.closest.normalize():new Vector3(1,0,0);
  const v=shift.clone().addScaledVector(u,-shift.dot(u));
  if(v.lengthSq()<1e-12){
    if(Math.abs(u.y)<.9)v.set(0,1,0);else v.set(0,0,1);
    v.addScaledVector(u,-v.dot(u));
  }
  v.normalize();
  const n=new Vector3().crossVectors(u,v);
  const project=p=>[p.dot(u),p.dot(v)];
  const bodyRadius=contact.envelope==='shield'?3.26:3.2;
  function frame({triangles,distance},label){
    ctx.resetTransform();ctx.setLineDash([]);
    ctx.fillStyle='#0c2030';ctx.fillRect(0,0,568,320);
    ctx.fillStyle='#fbf7e4';ctx.font='bold 24px system-ui';ctx.fillText(label,15,32);
    ctx.fillStyle='#9dbccd';ctx.font='20px system-ui';ctx.fillText('1 m',48,303);
    ctx.translate(224,160);ctx.scale(24,-24);
    ctx.fillRect(-8.6,-5.75,1,.09);
    const line=(a,b)=>{ctx.beginPath();ctx.moveTo(...project(a));ctx.lineTo(...project(b));ctx.stroke()};
    ctx.strokeStyle='#d5e6ec';ctx.lineWidth=.15;
    for(const triangle of triangles){
      const cut=[];
      for(let i=0;i<3;i++){
        const a=triangle[i],b=triangle[(i+1)%3],s=a.dot(n),t=b.dot(n);
        if(Math.abs(s)<1e-9)cut.push(a);
        if(s*t<0)cut.push(a.clone().lerp(b,s/(s-t)));
      }
      for(let i=1;i<cut.length;i++)line(cut[i-1],cut[i]);
      if(cut.length===3)line(cut[2],cut[0]);
    }
    for(const [center,r,color,dash] of [[zero,bodyRadius,'#ffb562',[]],[shift,3.2,'#66ead5',[.33,.16]]]){
      ctx.strokeStyle=color;ctx.fillStyle=color;ctx.setLineDash(dash);
      ctx.lineWidth=.13;ctx.beginPath();ctx.arc(...project(center),r,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.arc(...project(center),.14,0,Math.PI*2);ctx.fill();
    }
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    return {pixels,distance};
  }
  const original=t('Original','原始'),candidate=t('Candidate','候选');
  const prior=frame(left,original),next=frame(right,candidate);
  const text=el('output','',{id:'rib-distance'});
  function draw({pixels,distance}){
    ctx.putImageData(pixels,0,0);
    text.textContent=t('Intent to rib','意图终点至拱肋')+' · '+distance.toFixed(3)+' m / r '+bodyRadius.toFixed(2)+' m';
  }
  draw(next);
  return box('content',canvas,text,box('bar',
    button(original,()=>draw(prior),'original-rib'),button(candidate,()=>draw(next),'candidate-rib')));
}

export function repairPanel(menu){
  const edits=tidalEdits();
  const files=el('input','',{id:'repair-files',type:'file',accept:'.json,application/json',multiple:true});
  const steer=el('input','',{id:'repair-steering',type:'number',step:.1,min:0,max:2,value:0});
  const margin=el('input','',{id:'repair-margin',type:'number',step:.005,min:.005,max:.5,value:.12});
  const runout=el('input','',{id:'repair-runout',type:'checkbox'});
  const panel=box('content'),status=el('output','',{id:'repair-status',role:'status'});
  const reset=()=>{panel.replaceChildren();status.textContent=''};
  files.onchange=margin.oninput=steer.oninput=reset;
  runout.onchange=()=>{
    reset();
    steer.disabled=runout.checked;
    if(runout.checked)steer.value='0';
  };
  const run=button(t('Solve & replay','求解并重放'),async()=>{
    reset();
    const batch=Array.from(files.files),options={steering:steer.valueAsNumber,margin:margin.valueAsNumber,runout:runout.checked?48:0};
    if(!batch.length||batch.length>6||batch.some(f=>f.size>3e6))throw Error(t('Choose 1–6 JSON logs, up to 3 MB each.','请选择 1 至 6 条 JSON 航迹，每条至多 3 MB。'));
    status.textContent=t('Reading flights…','正在载入航迹…');
    const matches=()=>batch.length===files.files.length&&batch.every((f,i)=>f===files.files[i])&&
      options.steering===steer.valueAsNumber&&options.margin===margin.valueAsNumber&&!!options.runout===runout.checked;
    let result;
    try{
      const traces=await Promise.all(batch.map(async f=>JSON.parse(await f.text())));
      if(!run.isConnected||!matches())return;
      status.textContent=t('Checking contact and replaying chords…','正在核对接触并重放轨迹…');
      const reflight=traces.some(log=>log?.format==='v2w-tidal-flight/2');
      if(reflight&&traces.length!==1)throw Error(t('Check one repaired flight at a time.','每次仅可复核一条修订后的航迹。'));
      result=await experiment(run,{kind:reflight?'reflight':'tidal',traces,options});
    }finally{if(matches())status.textContent=''}
    if(!result||!matches())return;
    panel.append(button(t('Export analysis','导出分析'),()=>save('tidal-analysis.json',JSON.stringify(result)),'save-repair-study'));
    if(result.format==='v2w-tidal-study/1'){
      const [trial]=result.trials;
      status.textContent=t('Patched reflight','修订后重飞')+' · '+trial.status+' · '+(trial.tick??trial.ticks)+' t';
      const {theme,seed,opening,edits}=result.repair;
      panel.append(el('small',theme+' '+seed+' · '+opening+' m · '+edits.length+t(' local edits',' 处局部修订')+
        ' · '+t('reproduced impacts ','复现碰撞 ')+result.impactAudit.reproduced+'/'+result.impactAudit.reported,{id:'reflight-result'}));
      if(trial.feature)panel.append(el('small',trial.feature));
      return;
    }
    status.textContent=result.status+' · '+(result.reason??result.checked+t(' checks',' 次复核'));
    if(!result.repair)return;
    const {margin:reserve,challenge}=result.tube;
    panel.append(el('output',t('Full recorded tube','完整记录区间')+' · +'+reserve.toFixed(3)+' m ✓ · +'+
      challenge.margin.toFixed(3)+' m '+(challenge.witness?t('limit at tick ','触及界限于第 ')+challenge.witness.tick+' t':'✓'),
      {id:'tube-result'}));
    if(result.forecast){
      const {checked,challenge}=result.forecast;
      panel.append(el('output',t('Projected segments','直线外推弦段')+' × '+checked+' · +'+reserve.toFixed(3)+' m ✓ · +'+
        challenge.margin.toFixed(3)+' m '+(challenge.witness?t('limit at tick ','触及界限于第 ')+challenge.witness.tick+' t':'✓'),
        {id:'runout-result'}));
    }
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
        el('small',t('Section through the intended and measured endpoints. Orange is intent, dashed green is outcome. The distance is measured in 3D.','沿预期和实测终点剖切。橙色为意图，绿色虚线为实测结果。距离按三维网格计算。')));
    }
    for(const e of plan.edits){
      const tag=e.side===1?t('Right','右侧'):t('Left','左侧');
      panel.append(el('p',tag+' · ('+e.cell+', '+e.rib+') · Δx '+e.shift.toFixed(3)+' m · Δy '+e.lift.toFixed(3)+' m'));
    }
    if(result.status==='REPAIRED'&&edits.apply)panel.append(button(
      t('Apply to Tidal and save locally','应用到潮汐并本地保存'),()=>edits.apply(plan),'apply-repair'));
    if(result.status==='REPAIRED')panel.append(button(t('Export local repair','导出局部修订'),()=>{
      save('tidal-repair-'+plan.seed+'.json',JSON.stringify(plan));
    },'save-repair','primary'));
    if(result.status==='GUIDANCE')panel.append(el('p',t('This candidate needs a change of course. Only the study is available.','此候选需要修改轨迹，仅可导出研究记录。')));
  },'solve-repair','primary');
  menu.show(t('Tidal replay','潮汐重放'),box('content',
    el('small',t('Choose 1–6 complete Tidal 0.13 logs with the same seed, theme and opening. For a patched world choose one reflight log. Only the recorded chords are checked, with the patch in the file.',
      '选择 1 至 6 条主题、种子和开口一致的潮汐 0.13 完整航迹。修订后请单独载入一条重飞记录，系统按记录内的局部修订复核已观察弦段。')),
    el('a',t('Download the Snowmelt example','下载雪融航迹示例'),{href:'./examples/tidal/snowmelt-original-flight.json',download:'snowmelt-original-flight.json'}),
    files,field(t('Extra clearance · m','附加余量 · 米'),margin),
    field(t('Allowed track offset · m','允许航迹偏移 · 米'),steer),
    field(t('Project 0.4 s beyond contact','碰撞后直线外推 0.4 秒'),runout),
    el('small',t('Uses the incoming velocity and moves adjacent ribs outwards together. This estimate assumes no further turns. Reflight is required.',
      '按碰撞前速度估算，联动相邻拱肋向外移动。实际飞行还会转向，请重新试飞。')),
    el('small',t('Leave at zero for a world-only retry. Choose the original recipe in Skimmer to undo. Test again after importing.',
      '偏移设为零可仅修订世界。在 Skimmer 中选择原始配方即可撤销。导入后请重新试飞。')),run,status,panel,edits.body));
}
