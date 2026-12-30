import {makeAtlas,readAtlas,reviseAtlas,atmosphereAt} from '../stream/memory.js';
import {geometryRules,withAtlas} from '../src/project.js';
import {crossingForecast} from '../src/course.js';
import {size} from '../stream/field.js';
import {local as t} from './locale.js';
import {el,box,button,field,save} from './popover.js';
import {experiment} from './experiment.js';

const labels={
  manual:['Neutral','中性输入'],guide:['Pursuit','航路追踪'],glide:['Wharf pass','贴近码头']
};
function trials(state,accept){
  const details=el('details','',{id:'flight-lab'});
  const forecast=el('textarea','',{id:'forecast',rows:5,spellcheck:false,
    value:JSON.stringify(crossingForecast(state.p.atlas),null,2)});
  const result=box();
  const plan=button(t('Plan a crossing','规划交会'),async()=>{
    const a=state.p.atlas;
    result.replaceChildren();
    const answer=await experiment(plan,{kind:'passage',atlas:a,obstacles:JSON.parse(forecast.value)});
    if(!answer||a!==state.p.atlas)return;
    const {choice,status,trials}=answer;
    const initial=trials[0];
    result.append(el('output',t('First attempt','首次尝试')+' · '+initial.status+' → '+status,{id:'passage-result'}));
    const hit=initial.blockedBy;
    if(hit)result.append(el('small',hit.id+' · ≈ '+hit.at.toFixed(3)+' s · '+
      t('clearance ≤ ','净空 ≤ ')+(Math.ceil(hit.upperMargin*1000)/1000).toFixed(3)+' m',{id:'passage-witness'}));
    if(choice)result.append(el('p',t('Enter after ','推迟 ')+choice.delay.toFixed(1)+' s · '+t('axial speed ','纵向速度 ')+
      choice.axial.toFixed(1)+' m/s · '+t('arrival ','到达 ')+choice.arrival.toFixed(1)+' s'));
    result.append(button(t('Save candidate bounds','保存候选界限'),()=>save('passage.json',JSON.stringify(answer)),'save-passage'));
  },'plan-passage');
  const course=button(t('Explore three courses','试飞三轮'),async()=>{
    const a=state.p.atlas;
    result.replaceChildren();
    const report=await experiment(course,{kind:'course',atlas:a});
    if(!report||a!==state.p.atlas)return;
    result.append(el('small',t('Select a result to keep that terrain and the combined archive.','选择一次结果以保留其地形及合并后的档案。')));
    for(const [i,trial] of report.trials.entries()){
      const f=trial.flight;
      const item=button(t(...labels[f.strategy])+' · '+trial.status+' · '+Math.round(f.distance)+' m · '+f.passed+' ◇',()=>{
        if(a!==state.p.atlas)throw Error(t('World changed. Run again.','世界已改变，请重新试飞。'));
        const selected=readAtlas({...trial.atlas,revision:report.atlas.revision+1,archive:report.atlas.archive});
        accept(selected);
      },'take-trial-'+i);
      item.disabled=trial.status==='UNKNOWN';
      result.append(item);
    }
    result.append(button(t('Save runs & witness points','导出试飞与接触点'),()=>save('courses.json',JSON.stringify(report)),'save-course'));
  },'run-course','primary');
  details.append(el('summary',t('Flight studies','飞行实验')),
    el('small',t('Three scripted pilots try new districts. Save a run or choose which world to apply. The exercise uses local triangles and a spherical hull.',
      '三种脚本驾驶策略探索新街区。可保存记录或选择应用的世界。采用当地三角网格与球形机体。')),
    course,el('small',t('Predict a crossing with moving spheres. Use metres and seconds. Predictions end at through. The check starts at route entry.',
      '用移动球体预测交会，单位为米和秒。through 是预测截止时刻，从进入航路开始检查。')),
    field(t('Forecast','预测'),forecast),plan,result);
  return details;
}

export function memoryPanel(state,x,z,edit,refresh,slider,open){
  const a=state.p.atlas;
  function accept(atlas){
    edit(withAtlas(state.p,atlas));
    refresh();
  }
  if(!a)return button(t('Create memory from this coast','由此海岸创建记忆世界'),()=>{
    const p=state.p;
    accept(makeAtlas(p.theme,p.seed,geometryRules(p.rules)));
  },'start-memory');
  const panel=el('details','',{id:'world-memory',open});
  const before=a.styles.find(s=>s.x===x&&s.z===z),draft={...before,x,z,radius:before?.radius??3};
  const weather=atmosphereAt(a,(x+.5)*size,(z+.5)*size);
  const undo=button(t('Undo local','局部撤销'),()=>accept(reviseAtlas(state.p.atlas,{kind:'undo'})),'undo-local');
  const redo=button(t('Redo local','局部重做'),()=>accept(reviseAtlas(state.p.atlas,{kind:'redo'})),'redo-local');
  undo.disabled=!a.past.length;redo.disabled=!a.future.length;
  panel.append(el('summary',t('World memory & style','世界记忆与风格')),
    el('small',t('Paint the selected cell. Each changed value fades to the surroundings. Save the project to keep local history.',
      '绘制所选区块。改动的属性向周围渐变，保存工程后保留局部历史。')),
    box('bar',undo,redo),
    el('small',t('Brush','笔刷')+' · '+x+', '+z+' · '+a.styles.length+'/48'),
    slider('brush-radius',t('Radius · tiles','半径 · 区块'),draft.radius,[1,32],n=>{draft.radius=n},.5));
  for(const [axis,en,zh,min,max] of [
    ['uplift','Height scale','地势比例',.4,2],['industry','Industry','工业程度',0,1],['canopy','Canopy','植被覆盖',0,1],
    ['fractures','Coast breakup','海岸破碎度',0,1],['baySpacing','Bay spacing · m','开间节距 · 米',18,48],
    ['verticality','Tower height','建筑高度比例',.5,1.5],['age','Historic rooflines','历史屋顶形式',0,1],
    ['warmth','Light warmth','光照冷暖',-.5,.5],['mist','Mist','雾浓度',.45,1.7],['storm','Storm','风暴',0,1]
  ]){
    panel.append(slider('brush-'+axis,t(en,zh),draft[axis]??Number(weather[axis].toFixed(2)),[min,max],n=>{draft[axis]=n}));
  }
  panel.append(button(t('Apply brush','应用笔刷'),()=>{
    if(Object.keys(draft).length===3)throw Error(t('Move a style slider first','请先调整风格滑块'));
    accept(reviseAtlas(state.p.atlas,{...draft,kind:'style'}));
  },'paint-style','primary'));
  if(before)panel.append(button(t('Lift brush','清除笔刷'),()=>accept(reviseAtlas(state.p.atlas,{kind:'style',x,z,clear:true})),'clear-style'));
  const traffic=slider('traffic',t('Traffic','交通强度'),a.traffic,[0,1],n=>{
    const current=state.p.atlas;
    accept(reviseAtlas(current,{kind:'clock',traffic:n,tick:current.tick}));
  });
  const home=button(t('Remember this cell','记住此区块'),()=>{
    const current=state.p.atlas;
    accept(reviseAtlas(current,{kind:'visit',x,z,tick:current.tick}));
  },'remember-here');
  panel.append(traffic,home,el('small',t('Recent cells','最近区块')+' · '+a.visits.length+'/256 · '+t('Flights','航迹')+
    ' · '+a.archive.length+'/72 · '+a.tick+' t',{id:'memory-count'}));
  if(a.visits.length){
    const select=el('select','',{id:'memory-stop'});
    for(const [i,d] of a.visits.entries())select.add(new Option(d.x+', '+d.z+' · ×'+d.count,i));
    panel.append(select,button(t('Visit from above','前往俯瞰'),()=>{
      const cell=a.visits[Number(select.value)];
      const u=(cell.x+.5)*size,v=(cell.z+.5)*size;
      state.runtime.pose('overview',{mode:'overview',position:[u,880,v+100],target:[u,40,v],cut:42});
    },'visit-cell'));
  }
  panel.append(button(t('Export atlas','导出世界记忆'),()=>save('atlas-'+a.seed+'.json',JSON.stringify(state.p.atlas)),'save-atlas'));
  return box('content',panel,trials(state,accept));
}
