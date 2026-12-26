import {local as t} from './locale.js';
import {box,button,el,save,alertUser} from './popover.js';
import {diagnoseLeg,acceptLeg} from '../src/motion-feedback.js';
import {compileSemantic} from '../src/semantic.js';
import {verifySemantic} from '../src/semantic-study.js';
import {geometryRules} from '../src/project.js';

// Explicit study in an existing gallery. Never move a camera or change
// geometry in response to evidence text or a background event.
const studies=new WeakMap();
export function galleryStudy(runtime,menu,edit){
  let flight=studies.get(runtime);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  return function study(project,graph){
    const panel=box();
    const start=(id,from,to)=>{
      menu.close();
      runtime.pose('flight',{mode:'flight',position:from,target:to,cut:240});
      flight={id,from,to,project,hits:runtime.stats.hits,epoch:runtime.stats.rebuild?.epoch};
      studies.set(runtime,flight);
      alertUser(t('Fly west with W. Release at contact or after 50 m. Check clearance again in Genesis.',
        '按 W 向西直飞。触碰或飞满 50 米后松开，在生成规则中再次检查净空。'),7000);
    };
    const open=()=>{
      alertUser('');
      const compiled=compileSemantic(graph).project;
      const verified=verifySemantic(project);
      if(verified.failures.length||!same(geometryRules(project.rules),geometryRules(compiled.rules))||
        project.rules.radius!==compiled.rules.radius)throw Error(t('Restore the original terrain and body radius first.',
          '请先恢复工程的原始地形参数和运动半径。'));
      const body=box();
      const show=()=>menu.show(t('Gallery clearance','洞廊净空'),body);
      const valid=flight?.project===project&&flight.epoch===runtime.stats.rebuild?.epoch;
      let resultShown=false;
      if(valid){
        const {id,from,to,hits}=flight,impacts=runtime.stats.hits-hits;
        const hit=runtime.view().position;
        if(impacts){
          body.append(el('strong',t('Contact recorded','已记录触碰')+' · '+id));
          try{
            const tx=diagnoseLeg(graph,{from,to,impacts,hit},{scope:[id]});
            resultShown=true;
            const profile=el('canvas','',{width:600,height:136,className:'corridor-profile'});
            const context=profile.getContext('2d');
            const labels=[t('Goal','目标'),t('Contact','触碰'),t('Start','起点')];
            const positions=[to[0],hit[0],from[0]];
            profile.setAttribute('role','img');
            profile.setAttribute('aria-label',positions.map((v,i)=>labels[i]+' '+v.toFixed(1)+' m').join(' · '));
            context.fillStyle='#edf3ef';context.fillRect(0,0,600,136);
            context.fillStyle='#709e95';context.fillRect(72,63,456,3);
            context.textAlign='center';context.font='22px sans-serif';
            positions.forEach((v,i)=>{
              const x=72+456*(v-to[0])/(from[0]-to[0]);
              context.fillStyle=i===1?'#a94622':'#234d44';
              context.fillText(labels[i],x,36);
              context.beginPath();context.arc(x,64,8,0,Math.PI*2);context.fill();
              context.fillText(v.toFixed(1)+' m',x,109);
            });
            body.append(profile);
            const list=el('ul','',{className:'proposals'});
            tx.trials.forEach((row,i)=>{
              const chosen=i===tx.selected;
              const item=el('li',Math.abs(row.delta)+' m · '+(row.rejected?t('Rejected','未通过'):
                t('Margin ','余量 ')+row.after.margin.toFixed(1)+' m')+(chosen?t(' · Suggested',' · 建议'):''));
              if(chosen)item.className='suggested';
              list.append(item);
            });
            body.append(el('p',t('Compare westward extensions. This rebuilds terrain. Review the shortest valid option.',
              '比较向西延伸的距离。修改会重建地形，请检查满足净空的最短方案。')),list);
            if(tx.doc)body.append(button(t('Apply and return to start','应用并回到起点'),()=>{
              if(runtime.stats.pending||!same(runtime.project,project))throw Error(t('Wait for the current world.','请等待当前世界加载完毕。'));
              const next=acceptLeg(graph,tx);
              const revised={...project,sources:next.sources,rules:{...project.rules,galleries:next.rules.galleries}};
              edit(revised);start(id,from,to);flight.project=revised;
            },'gallery-apply','primary'));
            body.append(button(t('Export flight review','导出飞行复核记录'),()=>save('gallery.json',JSON.stringify(tx)),'gallery-export'));
          }catch{
            body.append(el('p',t('No verified end-wall contact. Repeat a straight flight from the marker.',
              '尚未确认端墙触碰。请从标记点沿直线重新飞行。')));
          }
        }else if(hit[0]<=to[0]&&Math.hypot(hit[1]-to[1],hit[2]-to[2])<1){
          resultShown=true;
          body.append(el('strong',t('Target passed without contact','已越过目标，未触碰')));
        }
      }
      if(resultShown){
        body.append(button(t('Look back toward the entrance','回望入口'),()=>{
          const {position,cut}=runtime.view();
          menu.close();
          runtime.pose('flight',{mode:'flight',position,target:[position[0]+60,position[1],position[2]],cut});
        },'gallery-look'));
      }else body.append(el('p',t('Start near an end wall and fly straight toward it. Reopen this panel after contact.',
        '从端墙附近出发，朝墙直飞。触碰后再打开此面板。')));
      if(!resultShown)for(const g of verified.navigation.underground)body.append(button(
        (g.layer?t('Lower gallery','下层洞廊'):t('Upper gallery','上层洞廊'))+' · '+g.id,
        ()=>start(g.id,g.end,g.blockedToward),'gallery-'+g.id));
      show();
    };
    panel.append(button(t('Check gallery clearance','检查洞廊净空'),open,'gallery-review'));
    return panel;
  };
}
