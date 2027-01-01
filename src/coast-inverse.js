// Inverse layout rules. Horizontal distances from images are design units.
// No material, object identity or traversable space is inferred from a gap.
import {makeProject,readProject} from './project.js';
import {validateSemantic} from './semantic.js';
import {glbSolids} from './scene.js';

const check=(ok,why)=>{if(!ok)throw RangeError('Coast inference · '+why)};
const round=n=>Math.round(n*1000)/1000;
const clip=(n,a,b)=>Math.min(b,Math.max(a,n));
const quantile=(values,q)=>values.sort((a,b)=>a-b)[Math.floor((values.length-1)*q)];

// Sparse 2 m plan cells with vertical returns above a robust datum. Connected
// components need area as well as height so single-sample spikes cannot vote.
function cloudComponents(record){
  const {points}=record;
  check(record.format==='v2w-points/1'&&record.units==='metres'&&Array.isArray(points)&&
    points.length>=24&&points.length<=65536&&points.every(p=>Array.isArray(p)&&p.length===3&&
      p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6)),'point cloud');
  const floor=quantile(points.map(p=>p[1]),.12),cells=new Map();
  for(const [x,y,z] of points){
    if(y<=floor+1)continue;
    const i=Math.floor(x/2),j=Math.floor(z/2),k=i+','+j;
    if(!cells.has(k))cells.set(k,{i,j,height:0});
    const cell=cells.get(k);
    cell.height=Math.max(cell.height,y-floor);
  }
  const parts=[];
  for(const [key,first] of cells){
    cells.delete(key);
    const group=[first];
    for(const {i,j} of group)for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
      const k=u+','+v;
      if(cells.has(k)){group.push(cells.get(k));cells.delete(k)}
    }
    if(group.length<4)continue;
    let x=0,z=0;
    for(const p of group){x+=2*p.i+1;z+=2*p.j+1}
    parts.push({x:x/group.length,z:z/group.length,h:quantile(group.map(p=>p.height),.8),area:4*group.length});
  }
  return parts.sort((a,b)=>b.area-a.area).slice(0,96);
}

// Pair hypotheses vote for distinct integer sites. Refit the full vector by
// regression on occupied indices. A missing bay costs support, never creates
// an observation. Two unit intervals rule out submultiples on uniform rows.
function repeat(parts){
  const proposals=[];
  for(const [i,a] of parts.entries())for(let j=i+1;j<parts.length;j++){
    const b=parts[j],vx=b.x-a.x,vz=b.z-a.z,length=Math.hypot(vx,vz);
    if(length<17||length>50)continue;
    const votes=new Map();
    for(const [id,p] of parts.entries()){
      if(Math.abs(p.h-a.h)>.32*Math.max(p.h,a.h))continue;
      const dx=p.x-a.x,dz=p.z-a.z,k=Math.round((dx*vx+dz*vz)/length**2);
      const residual=Math.hypot(dx-k*vx,dz-k*vz);
      if(Math.abs(k)>18||residual>.12*length||votes.get(k)?.residual<=residual)continue;
      votes.set(k,{k,id,residual,x:p.x,z:p.z});
    }
    const n=votes.size;
    if(n<4)continue;
    const row=[...votes.values()].sort((a,b)=>a.k-b.k),holes=row.at(-1).k-row[0].k+1-n;
    if(holes>n/2||row.filter(p=>votes.has(p.k-1)).length<2)continue;
    const mean=f=>row.reduce((s,p)=>s+f(p),0)/n;
    const k0=mean(p=>p.k),x0=mean(p=>p.x),z0=mean(p=>p.z),variance=mean(p=>(p.k-k0)**2);
    const x=mean(p=>(p.k-k0)*(p.x-x0))/variance,z=mean(p=>(p.k-k0)*(p.z-z0))/variance;
    const pitch=Math.hypot(x,z);
    if(pitch<18||pitch>48)continue;
    const rms=Math.sqrt(mean(p=>(p.x-x0-(p.k-k0)*x)**2+(p.z-z0-(p.k-k0)*z)**2));
    proposals.push({pitch:round(pitch),axis:[round(x/pitch),round(z/pitch)],holes,rms:round(rms),members:row.map(p=>p.id),
      score:n-.4*holes-rms/pitch});
  }
  const [best,...rest]=proposals.sort((a,b)=>b.score-a.score);
  if(!best)return {status:'UNKNOWN',reason:'insufficient repetition'};
  const options=[best];
  for(const p of rest){
    if(best.score-p.score>=.2||options.length>=4)break;
    if(options.every(v=>Math.abs(v.pitch-p.pitch)>1))options.push(p);
  }
  if(options.length>1)return {status:'UNKNOWN',reason:'competing spacings',
    alternatives:options.map(({score,...fit})=>fit)};
  const {score,...fit}=best;
  return {status:'INFERRED',...fit};
}

export function inferCoast(input,seed=8131){
  const {cloud,glb,doc,text='',source}=input;
  check([cloud,glb,doc].filter(v=>v!==undefined).length<=1,'one design frame');
  check(typeof text==='string'&&text.length<=6000,'brief');
  if(source)check(typeof source.file==='string'&&source.file.length<=240&&/^[a-f0-9]{64}$/.test(source.sha256),'source');
  let parts=[],metric='UNKNOWN',kind='brief',water=0,trees=0,views;
  if(cloud!==undefined){
    kind='cloud';parts=cloudComponents(cloud);metric='declared';
  }else if(glb!==undefined){
    kind='glb';metric='declared';
    parts=glbSolids(glb).filter(p=>p.size.every(n=>n>0)).slice(0,96)
      .map(p=>({x:p.center[0],z:p.center[2],h:p.size[1]}));
  }else if(doc!==undefined){
    kind='semantic';
    const valid=validateSemantic(doc);
    const estimates=valid.measurements.filter(m=>m.kind==='depth-reprojection');
    if(estimates.length){
      views={frames:estimates.length+1,matched:estimates.filter(m=>m.status==='INFERRED').length,
        corrected:estimates.filter(m=>m.status==='INFERRED'&&['local-pnp/1','drift-pnp/1'].includes(m.method)).length,
        hashes:valid.sources.map(s=>s.sha256).filter(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))};
    }
    for(const o of valid.objects){
      if(views&&o.subtype==='depth patch'&&new Set(o.support?.map(r=>r.source)).size<2)continue;
      if(o.kind==='grove'){trees++;continue}
      if(o.kind==='bend'){water++;continue}
      parts.push({x:o.position[0],z:o.position[2],h:o.scale[1]});
    }
  }
  check(parts.length||water||trees||text.trim(),'no supported structures');
  const repetition=repeat(parts),q=parts.length?quantile(parts.map(o=>o.h),.8):0;
  const theme=/山城|山港|山地|mountain|highport/i.test(text)?'highport':
    /船坞|船厂|工业|吊机|dock|shipyard|crane/i.test(text)?'shipyard':
    /群岛|海峡|风机|strait|islands?|wind/i.test(text)||water||trees?'strait':q>57?'highport':'shipyard';
  const rules={};
  if(repetition.status==='INFERRED')rules.baySpacing=repetition.pitch;
  const explicit=/(?:节距|开间|pitch|spacing)\s*([0-9]{1,3}(?:\.[0-9]+)?)/i.exec(text);
  if(explicit)rules.baySpacing=Number(explicit[1]);
  if(trees)rules.canopy=round(clip(.42+.14*trees,0,1));
  if(water)rules.fractures=round(clip(.45+.09*water,0,1));
  if(parts.length)rules.industry=round(clip(.32+.065*parts.length,.39,.98));
  if(/rain|雨/i.test(text))rules.rain=.92;
  if(/forest|林/i.test(text))rules.canopy=.94;
  const evidence={kind:'coast-inference',method:'integer-row/1',input:kind,metric,components:parts.length,
    heightP80:round(q),water,trees,...(views?{views}:{}),repetition,override:!!explicit,brief:text,
    unknown:['occlusion','category','free space'],...(source?{file:source.file,sha256:source.sha256}:{})};
  const project=readProject(makeProject(theme,seed,theme+' · '+seed,rules,[evidence]));
  return {project,evidence};
}
