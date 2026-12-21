import {field,ease,mix} from './field.js';

export const geoThemes=Object.freeze(['snowmelt','estuary']);
export const isGeo=theme=>geoThemes.includes(theme);
export const geoVersion='v2w-geography/1';
export const limitsGeo={
  relief:[.58,1.55,1],erosion:[0,1,.62],discharge:[.68,1.3,1],forest:[0,1,.79],
  temperature:[-.24,.24,0],settlement:[0,1,0],rain:[.28,1,.73],meander:[.45,1.25,1]
};
export function geoRules(theme,rules={}){
  if(!isGeo(theme)||!rules||typeof rules!=='object'||Array.isArray(rules)||
    Object.keys(rules).some(k=>!Object.hasOwn(limitsGeo,k)&&k!=='plan'&&k!=='paths'&&k!=='galleries'))throw RangeError('geography');
  const out={};
  for(const [key,[lo,hi,d]] of Object.entries(limitsGeo)){
    const value=Object.hasOwn(rules,key)?rules[key]:key==='settlement'&&theme===geoThemes[1]?.94:d;
    if(!Number.isFinite(value)||value<lo||value>hi)throw RangeError(key);
    out[key]=value;
  }
  const plan=Object.hasOwn(rules,'plan')?rules.plan:[];
  if(!Array.isArray(plan)||plan.length>40)throw RangeError('plan');
  const ids=new Set();
  out.plan=plan.map(({id,kind,x,z,w,d,h,yaw,lift})=>{
    if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,36}$/i.test(id)||ids.has(id)||
       !['bend','hall','grove','beacon','waypoint','plaza','rock'].includes(kind)||
       ![x,z,w,d,h,yaw].every(Number.isFinite)||Math.abs(x)>720||Math.abs(z)>720||
       w<2||d<2||h<1||w>96||d>96||h>140||Math.abs(yaw)>Math.PI)throw RangeError('anchor');
    ids.add(id);
    if(lift!==undefined&&(!['hall','plaza'].includes(kind)||!Number.isFinite(lift)||lift<=0||lift>180))throw RangeError('lift');
    return {id,kind,x,z,w,d,h,yaw,...(lift?{lift}:{})};
  });
  const role=out.plan.some(p=>p.kind==='bend')?'bend':'waypoint';
  const bends=out.plan.filter(p=>p.kind===role).sort((a,b)=>a.z-b.z);
  if(bends.some((p,i)=>Math.abs(p.x-110)>145||i&&(p.z-bends[i-1].z<15||
    Math.abs(p.x-bends[i-1].x)>(p.z-bends[i-1].z)*1.4)))throw RangeError('river gradient');
  if(Object.hasOwn(rules,'paths')){
    if(!Array.isArray(rules.paths)||rules.paths.length>24)throw RangeError('links');
    const edges=new Set();
    let pieces=0;
    out.paths=rules.paths.map(({from,to,width})=>{
      if(!ids.has(from)||!ids.has(to)||from===to||!Number.isFinite(width)||width<4||width>22)
        throw RangeError('connection');
      const key=[from,to].sort().join('.');
      const [a,b]=[from,to].map(id=>out.plan.find(p=>p.id===id));
      const length=Math.hypot(a.x-b.x,a.z-b.z);
      pieces+=Math.ceil(length/8);
      if(length<1||edges.has(key)||pieces>512)throw RangeError('duplicate or excessive path');
      edges.add(key);
      return {from,to,width};
    });
  }
  if(Object.hasOwn(rules,'galleries')){
    if(theme!=='snowmelt'||!Array.isArray(rules.galleries)||rules.galleries.length>6)throw RangeError('galleries');
    out.galleries=rules.galleries.map(({id,x0,x1,z0,z1,layer})=>{
      if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,36}$/i.test(id)||ids.has(id)||
        ![x0,x1,z0,z1].every(Number.isFinite)||x0< -650||x0> -330||x1< -145||x1> -105||
        z0< -720||z1>720||z1-z0<50||z1-z0>120||![0,1].includes(layer))throw RangeError('gallery bounds');
      ids.add(id);
      return {id,x0,x1,z0,z1,layer};
    });
  }
  return out;
}
export const sat=x=>Math.min(1,Math.max(0,x));
export const step=(a,b,x)=>ease(sat((x-a)/(b-a)));
export const basinWidth=2640,reach=1320;
const {abs,sin,cos,round,min,max}=Math;
export const station=(v,spacing=reach)=>110+spacing*round((v-110)/spacing);
const lakeZ=z=>station(z+495)-495;
// Still reaches share one stage. Outside them the downstream potential
// falls towards +Z. Bounded head keeps distant coordinates in camera range.
export function stage(z){
  const c=lakeZ(z),q=z-c,s=abs(q);
  const u=s<=90?c:c+Math.sign(q)*(s-90)*reach/(reach-180);
  return 74-22*Math.tanh(u/2300);
}

export function basin(theme,seed,rules){
  const r=geoRules(theme,rules);
  if(seed!==(seed>>>0))throw RangeError('seed');
  const {unit,noise}=field(seed),town=r.settlement>0;
  const bends=r.plan.filter(a=>a.kind==='bend').sort((a,b)=>a.z-b.z);
  const roads=r.plan.filter(a=>a.kind==='waypoint').sort((a,b)=>a.z-b.z);
  if(!bends.length)bends.push(...roads);
  const bank=(c,z)=>{
    const p=unit(c,33)*6.28,t=z*.003;
    let x=c+(town?38:83)*r.meander*(.68*sin(2.1*t+p)+.59*sin(t*.79-2*p)+.23*sin(4.6*t+p));
    if(c===110&&bends.length){
      const i=bends.findIndex(a=>a.z>=z);
      if(i<=0){
        const b=i===0?bends[0]:bends.at(-1);
        x=mix(b.x,x,step(0,215,abs(z-b.z)));
      }else{
        const a=bends[i-1],b=bends[i];
        x=mix(a.x,b.x,(z-a.z)/(b.z-a.z));
      }
    }
    return x;
  };
  function branch(c,mouth,side,u){
    const phase=unit(c,mouth,side)*6;
    const x=bank(c,mouth)+side*u;
    const z=mouth-u*.24+30*(sin(u*.011+phase)-sin(phase))+14*sin(u*.024);
    return {x,z,level:stage(mouth)+max(0,u-42)*(town?.01:.049)};
  }
  function hydro(x,z,c=station(x,basinWidth)){
    const axis=bank(c,z),dx=x-axis,side=dx<0?-1:1;
    const lake=1-step(34,143,abs(z-lakeZ(z)));
    const volume=.72+.24*r.rain+.19*Math.tanh(z/2200);
    let width=(29+8*sin(z*.012+c)+lake*(town?31:76))*r.discharge*volume;
    if(bends.length&&c===110){
      const i=bends.findIndex(p=>p.z>=z);
      const a=i<=0?(i===0?bends[0]:bends.at(-1)):bends[i-1],d=i<=0?a:bends[i];
      const t=d===a?0:sat((z-a.z)/(d.z-a.z));
      width=mix(max(19,mix(a.w,d.w,t)*.55)*r.discharge,width,step(0,150,max(a.z-z,z-d.z)));
    }
    const mouth=station(z+abs(dx)*.24-side*345)+side*345;
    const u=(x-bank(c,mouth))*side;
    const b=branch(c,mouth,side,max(0,u));
    const tributary=abs(z-b.z)+max(0,-u)+max(0,u-800)*.83;
    const minor=max(10.8,(21-.009*min(800,max(0,u)))*r.discharge*volume);
    const main=abs(dx)-width,delta=tributary-minor;
    const join=step(-4,11,main)*(1-step(9,178,delta));
    const kind=delta<main?'tributary':lake>.5?'lake':'channel';
    return {axis,kind,mouth,level:mix(stage(z),b.level,join),width,shore:min(main,delta),main,delta,
      volume:kind==='tributary'?volume*.32:volume};
  }
  function district(x,z){
    const c=station(x,basinWidth),cz=station(z),dx=abs(x-c),dz=abs(z-cz);
    const side=x<c?-1:1;
    const rank=cz===110&&c===110?2:Math.floor(unit(c,cz,29)*3);
    const core=side===(unit(c,cz,30)<.5?-1:1);
    const columns=1+Math.floor((core?2+rank:1+rank*.62)*r.settlement+.45);
    const rows=1+Math.floor((core?1+rank:rank*.6)*r.settlement+.3);
    const extent=170+columns*110,depth=rows*110;
    const inside=dx>=170&&dx<=extent&&dz<=depth;
    const grid=dx>=155&&dx<=extent+15&&dz<depth+15?
      min(abs(dx-170-round((dx-170)/110)*110),abs(dz-round(dz/110)*110)):Infinity;
    const road=min(dz,abs(dx-170),grid);
    const grade=stage(z)+14+min(920,abs(dx-170))*.016;
    return {c,cz,dx,dz,side,rank,columns,rows,extent,depth,inside,road,grade,
      zone:dx<274?'quay':dz<112?'civic':dx>extent-115?'farm':'homes'};
  }
  const cavern=z=>({upper:sin(z*.009)*32+11*cos(z*.016),lower:22*sin(z*.008+1)});
  const shaft=(z,lower=false)=>station(z-(lower?220:0),440)+(lower?220:0);
  function cave(x,z){
    const c=station(x,basinWidth),base=c-(town?955:304);
    const {upper,lower}=cavern(z);
    const a=base+upper,b=base+lower;
    const wide=16*cos(z*.018);
    const portal=shaft(z),pit=shaft(z,true);
    // Route only into the western bedrock. Reconstruct occupancy on both
    // owners from world coordinates so the old cave wall opens at the joint.
    const branch=r.galleries?.filter(g=>{
      const fold=sin(x*.048+g.layer)*5+sin(x*.097)*2;
      const width=(g.z1-g.z0)*.5+cos(x*.067+g.layer)*5;
      return x>=g.x0&&x<g.x1&&abs(z-(g.z0+g.z1)*.5-fold)<width;
    });
    const top=abs(x-a)<70+wide||abs(x-b)<58||!!branch?.some(g=>g.layer===0);
    const bottom=abs(x-b)<59-wide*.6||!!branch?.some(g=>g.layer===1);
    return {a,b,top,bottom,...(branch?.length?{branch}:{}),
      skylight:top&&Math.hypot((x-a)*.91,z-portal)<38&&(!town||abs(z-station(z))>50),
      drop:bottom&&top&&Math.hypot(x-b,z-pit)<30};
  }
  const level=(z,layer)=>stage(z)-(layer?116:59);
  function sample(x,z){
    const c=station(x,basinWidth),flow=hydro(x,z,c),v=max(0,flow.shore),scale=r.relief;
    // Folded ridges, alluvial fans and a channel-distance incision term.
    const broad=noise(x,z,610,87),fold=abs(sin((x+150*broad+z*.32)*.009+noise(x,z,300,31)*3));
    const ridge=step(68,535,v)*(.32+.68*fold);
    const crag=1-abs(noise(x,z,120,81)*2-1);
    const grit=noise(x,z,37,8);
    const foothills=step(4,175,v)*(24*broad+14*crag+grit*7);
    const wall=step(0,62,v)*step(.38,.77,noise(x,z,390,15))*82;
    const mountain=(135+252*noise(x,z,305,99)+54*crag+26*grit)*ridge;
    const scour=(1-.75*step(4,240,v))*r.erosion;
    let h=flow.level+min(6,flow.shore*.49)+scale*
      (foothills*(1-scour)+mountain*(1-.27*scour)+wall*(1-.41*scour));
    h=max(flow.level-11,h);
    const city=town?district(x,z):null;
    if(city){
      const {dx,dz,extent,depth,grade,road}=city;
      const terrace=max(155-dx,dx-extent,dz-depth);
      const cut=min(terrace,road);
      const approach=step(0,19,flow.shore)*(1-step(11,95,cut));
      // Let cultivated foothills step down before the graded frontage.
      const apron=(1-step(0,333,cut))*step(10,55,flow.shore);
      h=mix(h,grade+7+10*crag,apron*.83);
      h=mix(h,grade-.98+.21*grit,approach);
      if(road<=10)h=min(h,grade-1);
      if(flow.shore>0)h=max(flow.level+min(.42,flow.shore*.45),h);
    }
    for(const p of r.plan){
      if(p.kind!=='hall'&&p.kind!=='plaza')continue;
      const margin=Math.hypot(x-p.x,z-p.z)-Math.hypot(p.w,p.d)*.57;
      if(margin>26||flow.shore<=0)continue;
      const pad=district(p.x,p.z).grade-1;
      h=mix(h,pad,step(26,6,margin)*step(0,17,flow.shore));
    }
    const shade=noise(x,z,186,48);
    const wet=sat(.05+r.rain*.49+shade*.37-.29*step(44,370,v)+.36*(1-step(0,78,v)));
    const heat=sat(.78+.28*(broad-.5)-max(0,h-74)/425+r.temperature);
    return {x,z,h,flow,wet,heat,shade,city};
  }
  return {theme,seed,r,unit,noise,bank,branch,hydro,sample,district,cave,shaft,level,roads,town};
}
