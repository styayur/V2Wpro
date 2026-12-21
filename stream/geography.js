import {size} from './field.js';
import {mesh,tint} from './mesh.js';
import {basin,sat,step,stage,geoThemes,basinWidth,station} from './basin.js';
import {structures} from './settlement.js';
export {basin,geoThemes,geoVersion,geoRules,limitsGeo,isGeo,stage} from './basin.js';

const {abs,max,min,cos,sin}=Math;
const cell=10,n=size/cell;
export function community(p,slope){
  if(p.flow.shore<0)return 'bed';
  if(p.heat<.17)return 'snow';
  if(slope>.88||p.heat<.25)return 'scree';
  if(p.flow.shore<10)return 'sand';
  if(p.wet<.34)return 'steppe';
  if(p.heat<.49)return 'fir';
  if(p.shade>.53)return 'larch';
  return 'woodland';
}
const palette={snow:[0xb2c7d6,0xfff6ee],scree:[0x625461,0xb89b88],bed:[0x286368,0x719780],
  sand:[0xccac75,0xf1dbaa],steppe:[0xb87936,0xf4ca66],fir:[0x245850,0x79934d],
  woodland:[0x49754d,0xa8b34b],larch:[0x7d833b,0xe7b83f]};
const plantKinds=['fir','larch','woodland'];
export function geoEntry(theme){return [110,theme===geoThemes[1]?216:360,185]}
export function geoPose(theme,seed,rules,mode='orbit'){
  const b=basin(theme,seed,rules),z=b.town?550:110,c=b.cave(b.town?-845:-194,z);
  const cut=stage(110)-41;
  if(mode==='section')return {position:[c.a+265,250,z+260],target:[c.a,5,z],cut};
  if(mode==='lower')return {position:[c.a,b.level(z,0)+16,z],target:[b.cave(c.a,z-100).a,b.level(z-100,0)+9,z-100],cut};
  if(mode==='overview')return {position:[117,865,286],target:[110,80,70],cut};
  if(mode==='surface')return b.town?{position:[159,105,125],target:[345,99,105],cut}:
    {position:[b.bank(110,80),105,80],target:[b.bank(110,-146),78,-146],cut};
  if(mode==='flight')return {position:geoEntry(theme),target:[110,geoEntry(theme)[1]-27,0],cut};
  return b.town?{position:[-71,274,397],target:[209,83,47],cut}:
    {position:[365,371,488],target:[58,112,15],cut};
}
// Clip every water triangle against its actual three bed depths. Only the
// wet polygon enters the visual stream. GLBs and BVH groups use the dry mesh.
function flood(out,p,q,r){
  const ring=[];
  for(const [a,b] of [[p,q],[q,r],[r,p]]){
    if(a.depth>=0)ring.push(a.water);
    if((a.depth<0)!==(b.depth<0)){
      const t=a.depth/(a.depth-b.depth);
      ring.push(a.water.map((v,i)=>v+t*(b.water[i]-v)));
    }
  }
  for(let k=2;k<ring.length;k++)out.push(...ring[0],...ring[k-1],...ring[k]);
}

export function geography(theme,seed,x,z,rules,far=false){
  if(![x,z].every(v=>Number.isSafeInteger(v)&&abs(v)<=50000000))throw RangeError('tile');
  const b=basin(theme,seed,rules),X=x*size,Z=z*size;
  const m=mesh(theme,seed,x,z,far),s=structures(m,b,X,Z,far),liquid=[],grid=[],rooms=[];
  const {unit,r}=b;
  const biomes={},details={trees:0,waterCells:0,openings:0,subterranean:0};
  const trace=[];
  function point(u,v){
    // Displace only the unconstrained component on a shared edge.
    const gu=X+u,gv=Z+v;
    const jitter=b.town&&b.district(gu,gv).road<22?0:4.7;
    if(u!==0&&u!==size)u+=jitter*(unit(gu,gv,221)-.5);
    if(v!==0&&v!==size)v+=jitter*(unit(gu,gv,222)-.5);
    const a=b.sample(X+u,Z+v),c=b.cave(a.x,a.z);
    const k=b.noise(a.x,a.z,47,936),rock=b.noise(a.x,a.z,27,331);
    const terrain=[u,a.h,v];
    const levels=[0,1].map(i=>{
      const axis=i?c.b:c.a,base=b.level(a.z,i);
      const floor=base+max(-4,min(9,(abs(a.x-axis)-(i?16:12))*.21))+2.7*(k-.5);
      const top=base+31+6*rock+4*sin(a.z*.032)+4*k;
      const level=base+.4;
      return {bed:[u,floor,v],roof:[u,min(a.h-4,top),v],water:[u,level,v],depth:level-floor};
    });
    return {...a,bed:terrain,levels,depth:a.flow.level-a.h,water:[u,a.flow.level,v]};
  }
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)grid.push(point(i*cell,j*cell));
  const at=(i,j)=>grid[i+j*(n+1)];
  const room=(i,j)=>b.cave(X+(i+.5)*cell,Z+(j+.5)*cell);
  const sides=[[0,-1,0,1],[1,0,1,2],[0,1,2,3],[-1,0,3,0]];
  m.patch('watershed',()=>{
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const corners=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];
      const [a,k,c,d]=corners;
      const u=cell*i+5,v=cell*j+5,wx=X+u,wz=Z+v;
      const slope=Math.hypot(a.h-c.h,d.h-k.h)/14.142;
      const kind=community(a,slope),cave=room(i,j);
      if(cave.top||cave.bottom)rooms.push({i,j,corners,cave});
      if(cave.skylight){details.openings++;continue}
      biomes[kind]=(biomes[kind]??0)+1;
      const seedColor=sat(.18+.55*a.shade+.27*unit(wx,wz,11));
      let color=tint(...palette[kind],seedColor);
      const beach=(a.flow.shore+k.flow.shore+c.flow.shore+d.flow.shore)/4;
      if(beach<14)color=tint(tint(0x628375,0xe2bd83,step(-6,7,beach)),color,step(7,14,beach));
      if(kind==='scree')color=tint(color,0xe2b999,.3*(.5+.5*cos((a.h+c.h)*.24)));
      if(a.city?.inside&&a.flow.shore>18)color=tint(color,a.city.zone==='farm'?0xc89142:0xe0b37e,.57);
      m.tri(a.bed,d.bed,k.bed,color);m.tri(k.bed,d.bed,c.bed,color,.97);
      if(corners.some(p=>p.depth>=0)){
        flood(liquid,a,d,k);flood(liquid,k,d,c);details.waterCells++;
      }
    }
  });
  m.patch('gallery',()=>{
    for(const {i,j,corners,cave} of rooms){
      const neighbors=sides.map(([u,v])=>room(i+u,j+v));
      for(let layer=0;layer<2;layer++){
        const name=layer?'bottom':'top';
        if(!cave[name])continue;
        details.subterranean++;
        const pts=corners.map(a=>a.levels[layer]),[p,q,r0,t]=pts;
        const color=tint(layer?0x28556a:0x70414c,layer?0x67cacf:0xefaa5e,sat(corners[0].shade*.64+sin(unit(X+i,Z+j,32)*.7)*.23+sin(p.bed[1]*1.42)*.08));
        if(layer||!cave.drop){
          m.quad(p.bed,t.bed,r0.bed,q.bed,color);
          flood(liquid,p,t,r0);flood(liquid,p,r0,q);
        }
        if(!(layer?cave.drop:cave.skylight))m.quad(p.roof,q.roof,r0.roof,t.roof,tint(color,0x392f4a,.53));
        for(let k=0;k<4;k++){
          const [, ,a,d]=sides[k],next=neighbors[k],l=pts[a],e=pts[d];
          if(!next[name])m.quad(l.bed,l.roof,e.roof,e.bed,color,.81);
          if(!layer&&cave.skylight&&!next.skylight){
            const rim=(p,t,k)=>{
              const base=p.levels[0].roof;
              const dx=p.x-b.cave(p.x,p.z).a,dz=p.z-b.shaft(p.z);
              const u=unit(Math.round(p.x),Math.round(p.z),k);
              const flare=sin(t*Math.PI)*(.09+u*.29);
              return [base[0]+dx*flare,base[1]+t*(p.h-base[1]),base[2]+dz*flare];
            };
            let left=l.roof,right=e.roof;
            for(let step=1;step<=8;step++){
              const top=step===8?corners[a].bed:rim(corners[a],step/8,step);
              const far=step===8?corners[d].bed:rim(corners[d],step/8,step);
              const ochre=step===7?0xa7844b:step%3===1?0x7a594e:0xb67a55;
              m.quad(left,top,far,right,tint(ochre,color,.23),.67+.069*step);
              left=top;right=far;
            }
          }
          if(!layer&&cave.drop&&!next.drop)
            m.quad(l.bed,corners[a].levels[1].roof,corners[d].levels[1].roof,e.bed,0x3f5963);
        }
        const a=corners[0],u=i*10+5,v=j*10+5;
        const edge=abs(a.x-(layer?cave.b:cave.a));
        if(!cave.branch?.some(g=>g.layer===layer&&abs(Z+v-(g.z0+g.z1)*.5)<16)&&edge>37&&unit(a.x,a.z,layer,91)>.68&&!cave.skylight&&!cave.drop){
          const H=3+unit(a.x,a.z,layer,55)**2*19;
          const radius=2+unit(a.x,a.z,1)*4;
          const glowing=unit(a.x,a.z,443)>.72;
          m.stone(u,p.bed[1]-3,v,radius,4,H,[0x5f4959,glowing?(layer?0x59effb:0xffb545):0xa86654],radius-4,5,glowing?1.63:.75);
          m.stone(u,p.roof[1]+3,v,4,3,-H*.56,[0x533f59,0x967362],-1,5);
        }
      }
    }
  });
  m.patch('ecology',()=>{
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const p=at(i,j),q=at(i+1,j),a=at(i,j+1),c=at(i+1,j+1);
      const wx=p.x+5,wz=p.z+5;
      const slope=Math.hypot(p.h-c.h,q.h-a.h)/14.142,kind=community(p,slope);
      const chance=b.noise(wx,wz,78,4);
      if(!plantKinds.includes(kind)||unit(wx,wz,77)>r.forest*(.07+.59*step(.37,.78,chance))||
        min(p.flow.shore,q.flow.shore,a.flow.shore,c.flow.shore)<4||room(i,j).skylight||
        p.city&&(p.city.road<22||p.city.inside)||r.plan.some(o=>Math.hypot(o.x-wx,o.z-wz)<max(o.w,o.d)*.81+11))continue;
      const f=.15+unit(wx,wz,91)*.66,g=.15+unit(wx,wz,92)*.66;
      const y=f+g<=1?p.h+f*(q.h-p.h)+g*(a.h-p.h):c.h+(1-f)*(a.h-c.h)+(1-g)*(q.h-c.h);
      const h=(kind==='fir'?19:13)*(.5+unit(wx,wz,99)*.95);
      const interp=k=>f+g<=1?p[k]+f*(q[k]-p[k])+g*(a[k]-p[k]):c[k]+(1-f)*(a[k]-c[k])+(1-g)*(q[k]-c[k]);
      s.plant(interp('x'),y-.5,interp('z'),h,kind,69);details.trees++;
    }
  });
  s.settlement();
  // Compile explicit graph edges into decks. Stations in absolute space
  // give a single owner per segment even across signed tile boundaries.
  for(const {from,to,width} of r.paths??[]){
    const a=r.plan.find(o=>o.id===from),d=r.plan.find(o=>o.id===to);
    if(max(a.x,d.x)<X||min(a.x,d.x)>=X+size||max(a.z,d.z)<Z||min(a.z,d.z)>=Z+size)continue;
    const dx=d.x-a.x,dz=d.z-a.z,len=Math.hypot(dx,dz);
    if(len<1)throw RangeError('coincident endpoints');
    const count=Math.ceil(len/8),route=[];
    const point=i=>[a.x+dx*i/count,a.z+dz*i/count];
    for(let i=0;i<=count;i++){
      const [x,z]=point(i),p=b.sample(x,z);
      const y=max(p.h,p.flow.level)+3+((a.lift??0)*(count-i)+(d.lift??0)*i)/count;
      route.push({p:[x-X,y,z-Z],w:width/2,dx:dz/len,dz:-dx/len});
    }
    for(let i=1;i<=count;i++){
      const [x,z]=point(i-.5);
      if(x<X||x>=X+size||z<Z||z>=Z+size)continue;
      m.patch('link.'+from+'.'+to+'.'+i,()=>m.ribbon([route[i-1],route[i]],
        [[-1,0,0xe9c684],[1,0,0x855f4f],[1,-2,0x513947],[-1,-2,0x855f4f]]));
    }
  }
  for(const a of r.plan){
    if(a.x<X||a.x>=X+size||a.z<Z||a.z>=Z+size)continue;
    const p=b.sample(a.x,a.z),ground=max(p.h,p.flow.level),y=ground+(a.lift??0);
    if(a.lift)m.patch('pier.'+a.id,()=>{
      for(const side of [-1,1]){
        const u=side*a.w*.34;
        s.block(a.x+u*cos(a.yaw),ground-3,a.z+u*sin(a.yaw),3,a.lift+2,3,0x987456,a.yaw);
      }
    });
    const {id,w,d,h,yaw}=a;
    if(a.kind==='hall')s.house(a.x,y,a.z,w,d,h,yaw,'civic',id);
    else if(a.kind==='bend')trace.push({id,x:a.x,y:p.flow.level,z:a.z});
    else m.patch('anchor.'+id,()=>{
      if(a.kind==='waypoint')m.hint([a.x-X,y+28,a.z-Z],'path');
      if(a.kind==='plaza')s.block(a.x,y-4,a.z,w,4.65,d,0xe1bf90,yaw);
      if(a.kind==='grove')for(let j=0;j<12;j++){
        const x=a.x+w*(unit(j,334)-.5),z=a.z+d*(unit(j,659)-.5);
        s.plant(x,b.sample(x,z).h-1,z,h*(.55+unit(j,83)*.6),'larch',73);
      }
      if(a.kind==='rock')m.loft([0,.42,.87,1].map((t,i)=>Array.from({length:7},(_,k)=>{
        const ang=k*6.283/7+yaw,u=[.8,1,.71,.3][i];
        return [a.x-X+w*u*cos(ang)*.5,y-3+(h+3)*t,a.z-Z+d*u*sin(ang)*.5];
      })),[0x745954,0x987056,0xcf9864]);
      if(a.kind==='waypoint'){
        const center=stage(a.z),u=a.x-X,v=a.z-Z;
        const frame=(side,t)=>{
          const angle=t*Math.PI;
          return [u+(a.w/2+side*1.25)*cos(angle),center+h*.57+(h*.52+side*1.25)*sin(angle),v];
        };
        for(let i=0;i<16;i++){
          const k=i/16,l=(i+1)/16;
          m.quad(frame(-1,k),frame(-1,l),frame(1,l),frame(1,k),0xf35b27,1.4);
        }
        for(const side of [-1,1])s.block(a.x+side*a.w/2,center-13,a.z,2.6,h*.57+13,3.8,0x3f5965);
        const index=b.roads.findIndex(o=>o.id===a.id);
        const next=b.roads[index-1];
        if(next)trace.push({kind:'routes',a:[a.x,center+18,a.z],b:[next.x,stage(next.z)+18,next.z]});
      }
      if(a.kind==='beacon'){
        s.block(a.x,y-5,a.z,2,h+5,2,0xc35634);
        s.block(a.x,y+h,a.z,5,3,5,0xffd36b,yaw);
      }
    });
  }
  for(const layer of [0,1,2]){
    let last;
    for(let j=0;j<=11;j++){
      const wz=Z+j*20,c=station(X+110,basinWidth),rooms=b.cave(c-300,wz);
      const wx=layer===0?b.bank(c,wz):layer===1?rooms.a:rooms.b;
      const p=[wx,layer?b.level(wz,layer-1)+14:stage(wz)+38,wz];
      if(last&&last[0]>=X&&last[0]<X+size)trace.push({kind:layer?'tunnels':'routes',a:last,b:p});
      last=p;
    }
  }
  return {...m.finish(theme),x,z,far,liquid:new Float32Array(liquid),biomes,details,trace,lots:s.lots};
}
