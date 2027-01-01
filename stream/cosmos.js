// All distances in metres. X east, Y up, Z south. Map cells own their detail,
// including the piers of the shared navigation channel.
import {field,size,ease,mix} from './field.js';
import {mesh,tint} from './mesh.js';
import {catchment,freightPlan} from './catchment.js';
import {coastalStructures} from './quays.js';

export const cosmosThemes=Object.freeze(['shipyard','strait','highport']);
export const cosmosVersion='v2w-cosmos/1';
export const isCosmos=theme=>cosmosThemes.includes(theme);
export const cosmosLimits={
  uplift:[.4,2,1],rain:[0,1,.6],fractures:[0,1,.5],industry:[0,1,.7],canopy:[0,1,.5],
  designSpeed:[30,180,116],hull:[.5,6,3.2],turnRadius:[60,1200,420],
  acceleration:[3,32,14],reaction:[.05,1.2,.45],maneuver:[.05,1,.42],
  followHeight:[5,14,9],baySpacing:[18,48,32]
};
const regional={
  shipyard:{uplift:.72,fractures:.26,industry:.96,canopy:.38,rain:.46,baySpacing:26},
  strait:{uplift:1.14,fractures:.94,industry:.27,canopy:.9,rain:.89,baySpacing:41},
  highport:{uplift:1.84,fractures:.31,industry:.82,canopy:.61,rain:.58,baySpacing:23}
};
const clamp=x=>Math.max(0,Math.min(1,x));
const cell=x=>Number.isInteger(x)&&Math.abs(x)<=50000000;
const check=(ok,why)=>{if(!ok)throw RangeError('Cosmos · '+why)};
export function cosmosRules(theme,input={}){
  check(isCosmos(theme)&&input&&typeof input==='object'&&!Array.isArray(input),'theme / rules');
  for(const k of Object.keys(input))check(Object.hasOwn(cosmosLimits,k)||k==='districts','rule '+k);
  const r={};
  for(const [k,[lo,hi,initial]] of Object.entries(cosmosLimits)){
    const value=Object.hasOwn(input,k)?input[k]:regional[theme][k]??initial;
    check(Number.isFinite(value)&&value>=lo&&value<=hi,k);r[k]=value;
  }
  const districts=Object.hasOwn(input,'districts')?input.districts:[];
  check(Array.isArray(districts)&&districts.length<=96,'districts');
  const ids=new Set();r.districts=[];
  for(const d of districts){
    check(d&&Object.keys(d).length===3&&cell(d.x)&&cell(d.z)&&Number.isFinite(d.intensity)&&
      d.intensity>=0&&d.intensity<=1&&!ids.has(d.x+','+d.z),'district');
    ids.add(d.x+','+d.z);r.districts.push({x:d.x,z:d.z,intensity:d.intensity});
  }
  return r;
}
export function cosmosKey(theme){check(isCosmos(theme),'key');return 'v2w014-'+theme}
export function readCosmosKey(key){
  const theme=typeof key==='string'&&key.startsWith('v2w014-')&&key.slice(7);
  return isCosmos(theme)?{theme}:null;
}

// A straight chord of length vT overlooks at most a_n T² / 2 of lateral
// displacement from its initial tangent. Reserve this extra room in the deck
// and overhead spans. The longitudinal coordinate has unit derivative, so
// |curvature| <= |r''(z)| even in the two-dimensional bends.
function alignment(r,f){
  const v=r.designSpeed,desired=13+5*f.unit(941),vertical=4+2*f.unit(942);
  const limit=Math.min(1/r.turnRadius,r.acceleration/v**2,r.maneuver/v);
  const second=a=>Math.hypot(a*(.74+.26*1.71**2),vertical*.79**2);
  const omega=Math.min(1/147,Math.sqrt(limit/second(desired)));
  // The west freight lane ends at x=64. Find the largest feasible bend
  // before committing any geometry. Both excursion and miss are monotone.
  const fits=a=>a+1.08*(11+r.hull+second(a)*(omega*v*r.reaction)**2/2)<=45;
  let amplitude=desired;
  if(!fits(amplitude)){
    let lo=0,hi=desired;
    for(let i=0;i<22;i++){
      const mid=(lo+hi)/2;
      if(fits(mid))lo=mid;else hi=mid;
    }
    amplitude=lo;
  }
  const curvature=second(amplitude)*omega**2,acceleration=curvature*v*v;
  const miss=acceleration*r.reaction**2/2;
  const envelope={curvature,acceleration,angularRate:curvature*v,
    halfWidth:11+r.hull+miss,drop:Math.max(r.followHeight,r.hull+2),overhead:13+r.hull+miss};
  const path=z=>{
    check(Number.isFinite(z)&&Math.abs(z)<1.11e10,'station');
    const u=(z-180)*omega;
    return [110+amplitude*(.74*Math.cos(u)+.26*Math.cos(1.71*u)),25+vertical*Math.cos(.79*u),z];
  };
  return {path,envelope};
}
function coast(theme,seed,input){
  check(seed===(seed>>>0),'seed');
  const r=cosmosRules(theme,input),f=field(seed);
  return {r,f,...alignment(r,f)};
}
export function cosmosPath(theme,seed,input){return coast(theme,seed,input).path}
export function cosmosEnvelope(theme,seed,input){return coast(theme,seed,input).envelope}
export function cosmosSpawn(theme,seed,input){
  const {path,r}=coast(theme,seed,input),[x,y,z]=path(180);
  return {position:{x,y,z},yaw:0,pitch:0,speed:Math.min(66,r.designSpeed)};
}
export function cosmosRoute(theme,seed,input){
  const path=cosmosPath(theme,seed,input);
  return Array.from({length:16},(_,i)=>{
    const [x,y,z]=path(64-i*size);
    return {id:'reach.'+i,position:{x,y,z},radius:15};
  });
}

// A fault belt gives the cliffs their large-scale direction. A tributary is
// addressed by its absolute catchment and side. Its width and cut grow toward
// the sea. Fan material is placed at the mouth only. No tile-local flood fill.
function landscape({r,f,climate}){
  const {noise,unit}=f;
  function raw(x,z,weather){
    const u=x-110,d=Math.abs(u),side=Math.sign(u);
    const fault=d+125*Math.sin(z/370+side)+90*(noise(x,z,370,84)-.5);
    const fold=.5+.5*Math.cos(fault/85);
    const shore=96+30*noise(x,z,315,45);
    const inland=ease(clamp((d-70)/210));
    const catchment=Math.round(z/530),a=unit(side,catchment,18);
    const mouth=530*catchment+108*(a-.5);
    const along=Math.max(0,d-shore);
    const axis=mouth+33*Math.sin(along/69+a*5)+15*Math.sin(along/28);
    const yieldAtMouth=r.rain*(.4+.6*unit(side,catchment,88));
    const runoff=yieldAtMouth*Math.exp(-along/830)*clamp(1-Math.abs(z-axis)/(31+35*yieldAtMouth));
    const sediment=yieldAtMouth*Math.max(0,1-Math.hypot((d-shore)/67,(z-axis)/80));
    const islands=(weather?.fractures??r.fractures)*(.31+.84*noise(x,z,182,28));
    const bed=(-18+23*ease(clamp((d-65)/49)))+
      inland*(weather?.uplift??r.uplift)*(45+121*fold+76*(noise(x,z,85,21)-.5)-islands*136);
    const terrain=bed-inland*runoff*70+sediment*15;
    // Grade the quay at the shared coast profile. Fan deposition can rise
    // through the dock or obstruct a freight vessel if clipped by cell only.
    // Smoothly restore natural contours behind the waterfront.
    const backshore=ease(clamp((d-112)/34));
    const apron=-14+17*ease(clamp((d-71)/30));
    const height=mix(Math.min(terrain,apron),terrain,backshore);
    const moisture=clamp(r.rain*(.55+noise(x,z,163,122)*.6)+.45*runoff-.0007*height);
    const temperature=clamp(.84-.0022*height+.17*(noise(x,z,800,51)-.5));
    const access=Math.max(0,1-Math.abs(d-shore)/345)*Math.exp(-Math.max(0,height-9)/120);
    const density=r.districts.find(t=>t.x===Math.floor(x/size)&&t.z===Math.floor(z/size))?.intensity??weather?.industry??r.industry;
    const pressure=clamp(density*(.28+access+.38*sediment)*(.62+.65*noise(x,z,415,46)));
    return {height,runoff,sediment,moisture,temperature,access,pressure};
  }
  return climate?catchment(raw,climate,r,f):raw;
}
function surface(c,climate,x,z){
  const sample=landscape({...c,climate});
  const railHeight=station=>36+c.envelope.overhead+8*Math.cos(station/300);
  const freight=climate&&x!==0?freightPlan({x,X:x*size,Z:z*size,sample},railHeight):null;
  return {sample:freight?.grade??sample,freight,railHeight};
}
export function coastSurvey(theme,seed,x,z,input){
  return buildSurvey(theme,seed,x,z,input);
}
export function buildSurvey(theme,seed,x,z,input,climate){
  check([x,z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1.1e10),'survey');
  return surface(coast(theme,seed,input),climate,Math.floor(x/size),Math.floor(z/size)).sample(x,z);
}
export function cosmosTile(theme,seed,x,z,far=false,input){
  return buildCoast(theme,seed,x,z,far,input);
}
export function buildCoast(theme,seed,x,z,far,input,climate,form){
  check(cell(x)&&cell(z)&&typeof far==='boolean','cell');
  const c=coast(theme,seed,input),m=mesh(theme,seed,x,z,far),{sample,freight,railHeight}=surface(c,climate,x,z);
  const X=x*size,Z=z*size,lots=[],trace=[],biomes={};
  const details={trees:0,waterCells:0,openings:0,subterranean:0};
  const patch=(kind,i,draw)=>m.patch([kind,x,z,i].join('.'),draw);
  const values=new Map();
  function vertex(i,j){
    const k=j*23+i;
    if(!values.has(k)){
      const q=sample(X+10*i,Z+10*j);
      values.set(k,{...q,p:[10*i,q.height,10*j]});
    }
    return values.get(k);
  }
  function face(a,b,d){
    const y=(a.height+b.height+d.height)/3;
    const slope=(Math.max(a.height,b.height,d.height)-Math.min(a.height,b.height,d.height))/10;
    const kind=y<=0?'seabed':y<8?'beach':slope>1.1?'cliff':a.temperature<.35?'alpine':'forest';
    biomes[kind]=(biomes[kind]??0)+1;
    if(y<0)details.waterCells++;
    const color=kind==='seabed'?0x18526b:kind==='beach'?tint(0xf3bf89,0xa98567,a.sediment):
      kind==='cliff'?tint(0x344459,0x957b71,clamp(y/195)):kind==='alpine'?0xdec7b7:
      tint(0xa49563,0x337767,a.moisture);
    const wet=a.basin&&y>0&&slope<1.1?clamp((a.runoff-.45)*2)*a.basin.strength:0;
    m.tri(a.p,b.p,d.p,wet?tint(color,0x3f8587,wet):color,.91+.09*clamp(y/100));
  }
  // Distant cells retain every boundary sample. Only the open interior is
  // simplified. The same coarse triangle fan stitches each four-cell group.
  patch('coast',0,()=>{
    const step=far?2:1;
    for(let i=0;i<22;i+=step)for(let j=0;j<22;j+=step){
      const a=vertex(i,j),b=vertex(i,j+step),d=vertex(i+step,j+step),e=vertex(i+step,j);
      if(!far||i>0&&i<20&&j>0&&j<20){face(a,b,e);face(b,d,e);continue}
      const border=[a,i===0&&vertex(0,j+1),b,j===20&&vertex(i+1,22),d,
        i===20&&vertex(22,j+1),e,j===0&&vertex(i+1,0)].filter(Boolean);
      const center=vertex(i+1,j+1);
      border.forEach((v,k)=>face(center,v,border[(k+1)%border.length]));
    }
  });
  coastalStructures({...c,form,seed,x,z,X,Z,m,theme,far,sample,freight,railHeight,patch,lots,trace,details});
  const liquid=new Float32Array([0,0,0,0,0,size,size,0,0,size,0,0,0,0,size,size,0,size]);
  return {...m.finish(cosmosVersion),x,z,far,liquid,lots,trace,details,biomes};
}
