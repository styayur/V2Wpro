import {field,hash,size} from './field.js';
import {isCosmos,cosmosRules,buildSurvey,cosmosRoute,cosmosSpawn,cosmosPath,buildCoast} from './cosmos.js';

const format='v2w-atlas/1',generator='v2w-cosmos/1@0.15.0';
const check=(ok,why)=>{if(!ok)throw RangeError('Atlas · '+why)};
const range=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const nat=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const where=d=>d.x+','+d.z;
const coordinates=d=>d&&Number.isInteger(d.x)&&Number.isInteger(d.z)&&Math.max(Math.abs(d.x),Math.abs(d.z))<=50000000;
const dimensions={warmth:[-.5,.5],mist:[.45,1.7],storm:[0,1],industry:[0,1],canopy:[0,1],uplift:[.4,2],
  fractures:[0,1],baySpacing:[18,48],verticality:[.5,1.5],age:[0,1],watershed:[0,1],season:[0,1]};
const axes=Object.entries(dimensions);
const strategies=['manual','guide','glide'];
const trusted=new WeakSet();
function freeze(value){
  if(value&&typeof value==='object'){
    for(const part of Object.values(value))freeze(part);
    Object.freeze(value);
  }
  return value;
}
function cell(d){
  check(coordinates(d),'cell');
  return {x:d.x,z:d.z};
}
function style(d){
  const out={...cell(d),radius:d.radius};
  check(range(d.radius,1,32),'radius');
  for(const [key,bounds] of axes)if(Object.hasOwn(d,key)){
    check(range(d[key],...bounds),key);
    out[key]=d[key];
  }
  check(Object.keys(out).length>3,'empty style');
  return out;
}
function zone(d){
  check(range(d.intensity,0,1),'zone');
  return {...cell(d),intensity:d.intensity};
}
function visit(d){
  check(nat(d?.tick)&&nat(d.count,4294967295)&&d.count>0,'visit');
  return {...cell(d),tick:d.tick,count:d.count};
}
// A portable flight policy can be tried against a different terrain. It
// records station Z rather than odometer distance, which changes with bank.
function readPilot(p){
  check(p&&Number.isFinite(p.wing)&&range(Math.abs(p.wing),24,96)&&range(p.lead,.75,3)&&
    range(p.speed,20,95)&&range(p.drop,2,14)&&Array.isArray(p.avoid)&&p.avoid.length<=4&&
    Array.from(p.avoid).every(z=>range(z,-1300,180)),'pilot');
  return {wing:p.wing,lead:p.lead,speed:p.speed,drop:p.drop,avoid:p.avoid.slice()};
}
// Return an aim point, never an instruction to jump to an unchecked position.
// Use the strongest local attenuation. Multiplying overlapping failures can
// collapse a whole pass onto the centreline.
export function pilotTarget(input,z,policy){
  const a=readAtlas(input),p=readPilot(policy);
  check(range(z,-1600,180)&&p.speed<=a.rules.designSpeed,'target');
  const t=Math.min(1,(180-z)/520),target=atlasPath(a)(z);
  const gain=p.avoid.reduce((g,station)=>{
    const u=(z-station)/(1.6*p.lead*p.speed);
    return Math.min(g,1-.84*Math.exp(-.5*u*u));
  },1);
  target[0]+=p.wing*t*t*(3-2*t)*gain;
  target[1]-=p.drop*t*gain;
  return target;
}
function flight(d,atlas){
  check(d&&atlas.seed===d.seed&&atlas.theme===d.theme&&strategies.includes(d.strategy)&&
    nat(d.samples)&&d.samples>0&&range(d.elapsed,0,1e9)&&range(d.distance,0,1e12)&&
    range(d.meanSpeed,0,1e4)&&range(d.peakBank,0,2*Math.PI)&&range(d.nearFraction,0,1)&&
    nat(d.impacts)&&nat(d.passed)&&range(d.peakHeight,-1e6,1e6),'flight');
  const {theme,seed,strategy,samples,elapsed,distance,meanSpeed,peakBank,nearFraction,impacts,passed,peakHeight}=d;
  const result={theme,seed,strategy,samples,elapsed,distance,meanSpeed,peakBank,nearFraction,impacts,passed,peakHeight};
  if(Object.hasOwn(d,'pilot')){
    check(strategy==='glide','pilot mode');
    result.pilot=readPilot(d.pilot);
    if(impacts){
      check(range(d.impactZ,-1300,180),'impact station');
      result.impactZ=d.impactZ;
    }
  }
  return result;
}
// Preserve short, unusual low passes as well as long successful routes.
// Compare progress only within one behaviour cell. Keep collisions in a
// separate cell so a corrected route cannot erase its counterexample.
function niche(d){
  return [d.pilot?'wharf':d.strategy,d.nearFraction>.75?2:d.nearFraction>.25?1:0,d.peakBank>.65,
    !!d.impacts,d.pilot?d.pilot.wing>0:d.meanSpeed>95].join('/');
}
function history(d){
  check(d&&['zone','style'].includes(d.kind),'edit');
  const parse=d.kind==='zone'?zone:style;
  const next=d.next===null?null:parse(d.next),prior=d.prior===null?null:parse(d.prior);
  check((prior||next)&&(!prior||!next||where(prior)===where(next)),'history owner');
  return {kind:d.kind,next,prior};
}
function rows(values,max,parse,key=where){
  check(Array.isArray(values)&&values.length<=max,'capacity');
  const out=Array.from(values,value=>parse(value));
  if(key)check(new Set(out.map(key)).size===out.length,'duplicate entry');
  return out;
}
export function atlasKey(theme){check(isCosmos(theme),'theme');return 'v2w015-'+theme}
export function readAtlasKey(key){
  const theme=typeof key==='string'&&key.startsWith('v2w015-')&&key.slice(7);
  return isCosmos(theme)?{theme}:null;
}
export function makeAtlas(theme,seed,rules={}){
  return readAtlas({format,generator,theme,seed,rules:cosmosRules(theme,rules),revision:0,tick:0,traffic:.5,
    styles:[],visits:[],archive:[],past:[],future:[]});
}
export function readAtlas(a){
  if(trusted.has(a))return a;
  check(a?.format===format&&a.generator===generator&&nat(a.seed,4294967295)&&isCosmos(a.theme)&&
    nat(a.revision)&&nat(a.tick)&&range(a.traffic,0,1)&&a.rules&&typeof a.rules==='object','identity');
  const rules=cosmosRules(a.theme,a.rules);
  check(Object.keys(a.rules).length===Object.keys(rules).length,'rule set');
  const result={format,generator,theme:a.theme,seed:a.seed,rules,revision:a.revision,tick:a.tick,traffic:a.traffic,
    styles:rows(a.styles,48,style),visits:rows(a.visits,256,visit),archive:rows(a.archive,72,d=>flight(d,a),niche),
    past:rows(a.past,32,history,null),future:rows(a.future,32,history,null)};
  check(result.past.length+result.future.length<=32,'history length');
  const order=(u,v)=>u.x-v.x||u.z-v.z;
  rules.districts.sort(order);
  result.styles.sort(order);
  // Validate replay using scratch maps. Reject forged jumps without executing
  // arbitrary patches, changing another cell or weakening the storage bounds.
  for(const direction of ['past','future']){
    const state={style:new Map(result.styles.map(s=>[where(s),s])),zone:new Map(rules.districts.map(s=>[where(s),s]))};
    for(const e of result[direction].slice().reverse()){
      const map=state[e.kind],key=where(e.next??e.prior);
      const [from,to]=direction==='past'?[e.next,e.prior]:[e.prior,e.next];
      check(JSON.stringify(map.get(key)??null)===JSON.stringify(from),'inconsistent '+direction);
      if(to)map.set(key,to);else map.delete(key);
      check(map.size<=(e.kind==='style'?48:96),'history capacity');
    }
  }
  trusted.add(freeze(result));
  return result;
}
// Exact key for caches and replay bindings. A visit, flight or clock update
// never replaces geometry. Include the brush field even at zero coverage.
export function atlasIdentity(input){
  const {generator,theme,seed,rules,styles}=readAtlas(input);
  return JSON.stringify({format,generator,theme,seed,rules,styles});
}
function apply(dst,e,revert){
  const list=e.kind==='style'?dst.styles:dst.rules.districts;
  const index=list.findIndex(d=>where(d)===where(e.next??e.prior));
  const value=revert?e.prior:e.next;
  if(!value)list.splice(index,1);
  else if(index<0)list.push(value);
  else list[index]=value;
}
export function reviseAtlas(input,event){
  const a=readAtlas(input);
  check(event&&typeof event==='object','event');
  const out={...a,rules:{...a.rules,districts:a.rules.districts.slice()},revision:a.revision+1,
    styles:a.styles.slice(),past:a.past.slice(),future:a.future.slice()};
  if(event.kind==='clock'){
    check(nat(event.tick)&&range(event.traffic,0,1),'clock');
    out.tick=event.tick;out.traffic=event.traffic;
  }else if(event.kind==='visit'){
    const d=cell(event),previous=a.visits.find(v=>where(v)===where(d));
    check(nat(event.tick),'visit tick');
    out.visits=[{...d,tick:event.tick,count:Math.min(4294967295,1+(previous?.count??0))},
      ...a.visits.filter(v=>where(v)!==where(d))].slice(0,256);
  }else if(event.kind==='flight'){
    const record=flight(event.flight,a),old=a.archive.find(d=>niche(d)===niche(record));
    const quality=d=>d.passed*5+Math.log1p(d.distance)-Math.log1p(d.impacts);
    if(old?quality(record)>quality(old):a.archive.length<72)
      out.archive=[...a.archive.filter(d=>niche(d)!==niche(record)),record];
  }else if(event.kind==='zone'||event.kind==='style'){
    const loc=cell(event),next=event.clear===true?null:event.kind==='zone'?zone(event):style(event);
    const list=event.kind==='zone'?a.rules.districts:a.styles;
    const prior=list.find(d=>where(d)===where(loc))??null;
    if(JSON.stringify(prior)===JSON.stringify(next))return a;
    const change={kind:event.kind,next,prior};
    apply(out,change,false);
    out.past=[...a.past.slice(-31),change];out.future=[];
  }else if(event.kind==='undo'||event.kind==='redo'){
    const undo=event.kind==='undo',from=undo?out.past:out.future,to=undo?out.future:out.past;
    if(!from.length)return a;
    const e=from.pop();apply(out,e,undo);to.push(e);
  }else throw RangeError('Atlas · event');
  return readAtlas(out);
}

// Blend compact radial profiles per attribute. A weather brush has no weight
// in a terrain field. Filtering by support is independent of the camera.
function climate(a,x,z){
  const r=a.rules,{noise}=field(a.seed);
  const styles=a.styles.filter(s=>Math.abs(s.x-x)<=s.radius+4&&Math.abs(s.z-z)<=s.radius+4);
  return (X,Z)=>{
    const u=X/size-.5,v=Z/size-.5;
    const coast=noise(u,v,7,731)-.5,moisture=noise(u,v,4,732)-.5;
    const values={warmth:coast*.52,mist:1+moisture*.65,storm:.4+moisture*.75,
      industry:r.industry+coast*.63,canopy:r.canopy+moisture*.64,uplift:r.uplift-coast*.74,
      age:0,verticality:1,fractures:r.fractures,baySpacing:r.baySpacing,watershed:0,season:.5};
    const sums={},weights={};
    for(const s of styles){
      const q=Math.hypot(s.x-u,s.z-v)/s.radius;
      if(q>=1)continue;
      const w=(1-q)**4*(1+4*q);
      for(const [k] of axes)if(Object.hasOwn(s,k)){
        sums[k]=(sums[k]??0)+w*s[k];weights[k]=(weights[k]??0)+w;
      }
    }
    for(const [k,[lo,hi]] of axes){
      const weight=weights[k]??0;
      values[k]=Math.min(hi,Math.max(lo,(Math.max(0,1-weight)*values[k]+(sums[k]??0))/Math.max(1,weight)));
    }
    return values;
  };
}
export function atmosphereAt(input,x,z){
  const a=readAtlas(input);
  check([x,z].every(n=>range(n,-1.1e10,1.1e10)),'coordinates');
  return climate(a,Math.floor(x/size),Math.floor(z/size))(x,z);
}
export function atlasSurvey(input,x,z){
  const a=readAtlas(input),sample=climate(a,Math.floor(x/size),Math.floor(z/size));
  return buildSurvey(a.theme,a.seed,x,z,a.rules,sample);
}
export function atlasTile(input,x,z,far=false){
  const a=readAtlas(input),sample=climate(a,x,z);
  const center=sample((x+.5)*size,(z+.5)*size);
  const rules={...a.rules,industry:center.industry,canopy:center.canopy,baySpacing:center.baySpacing};
  const tile=buildCoast(a.theme,a.seed,x,z,far,rules,sample,center);
  tile.layout='v2w-atlas/1';
  return tile;
}
export function atlasRoute(input){const a=readAtlas(input);return cosmosRoute(a.theme,a.seed,a.rules)}
export function atlasPath(input){const a=readAtlas(input);return cosmosPath(a.theme,a.seed,a.rules)}
export function atlasSpawn(input){const a=readAtlas(input);return cosmosSpawn(a.theme,a.seed,a.rules)}
export function proposeAtlas(input){
  const a=readAtlas(input),entries=a.archive;
  const count=k=>entries.filter(d=>d.strategy===k).length;
  // Fill empty strategies first. After that, rotate even when every new
  // flight lands in an already occupied niche.
  const strategy=strategies.find(k=>!count(k))??strategies[Math.floor(a.revision/2)%3];
  const low=entries.filter(d=>d.nearFraction>.75),risk=low.filter(d=>d.impacts).length;
  const same=entries.filter(d=>d.strategy===strategy);
  const recover=risk>low.length/2||same.length>0&&same.every(f=>f.impacts),step=hash(a.seed,a.revision,entries.length);
  const z=-2-step%6;
  const owner=a.styles.length===48&&!a.styles.some(s=>s.x===0&&s.z===z)?null:{x:0,z};
  if(!owner)throw RangeError('Atlas · style capacity');
  const event={kind:'style',...owner,radius:3+step%4,
    industry:recover?.26:.72+.26*((step>>>8)%100)/100,
    canopy:recover?.84:.36,uplift:recover?.76:1.56,
    warmth:recover?-.15:.21,mist:recover?.68:1.12,storm:recover?.08:.38};
  return {atlas:reviseAtlas(a,event),strategy,reason:recover?'recovery':'exploration'};
}
