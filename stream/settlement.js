// Terrain-following lots and road sections. All coordinates passed to this
// module are absolute. Only the final vertices use the tile-local frame.
import {size} from './field.js';
import {station,basinWidth} from './basin.js';
import {tint} from './mesh.js';
const {abs,sin,cos,min,max,round}=Math;
export function structures(m,b,X,Z,far){
  const {unit,district,hydro}=b;
  const local=(x,y,z)=>[x-X,y,z-Z];
  function frame(x,y,z,w,d,yaw=0){
    const c=cos(yaw),s=sin(yaw);
    const point=(u,v,t)=>local(x+u*c-t*s,y+v,z+t*c+u*s);
    const ring=(v,r=1)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,k])=>point(a*w*r/2,v,k*d*r/2));
    return {point,ring};
  }
  function block(x,y,z,w,h,d,color,yaw=0){
    const {ring}=frame(x,y,z,w,d,yaw);
    m.loft([ring(0),ring(h)],[color]);
  }
  const lots=[];
  function house(x,y,z,w,d,h,yaw=0,zone='civic',id=''){
    const {ring,point}=frame(x,y,z,w,d,yaw);
    const kind=unit(round(x),round(z),331),tower=h>40;
    const wall=tint(0xf7dfb5,zone==='quay'?0xe6a462:0xd08d6f,kind*.94);
    const tile=kind<.24||tower?0x307475:kind<.72?0xab4e36:0x643e44;
    const rise=min(h*.32,min(w,d)*.47);
    const eave=h-rise;
    m.patch(id?'anchor.'+id:'house.'+zone,()=>{
      if(!far)m.loft([ring(-3,1.05),ring(.75,1.05)],[0x826955]);
      m.loft([ring(far?-3:.74),ring(eave)],[wall]);
      if(tower){
        m.loft([ring(eave*.68,1.12),ring(eave*.72,1.12)],[tile]);
        m.loft([ring(eave,1.19),ring(h,.08)],[tile]);
        if(!far)m.loft([ring(h,.06),ring(h+3,.01)],[0xe9ba50]);
      }else{
        const [a,k,c,l]=ring(eave,1.13),u=point(-w*.36,h,0),v=point(w*.36,h,0);
        m.quad(a,k,v,u,tile);m.quad(l,u,v,c,tile,.86);
        m.tri(a,u,l,tile,.71);m.tri(k,c,v,tile,.95);
        if(!far&&kind>.47)block(x+w*.19*cos(yaw),eave+y,z+w*.19*sin(yaw),1.55,rise+1.8,1.7,0x875644,yaw);
      }
      if(far)return;
      for(const side of [-1,1]){
        const u=side*(w/2+.1),panels=tower?6:2;
        for(let i=0;i<panels;i++){
          const v=1+i*eave/panels,v2=min(v+eave/panels*.51,eave);
          for(const q of [-.22,.22]){
            const t=d*q;
            m.quad(point(u,v,t-1.22),point(u,v,t+1.22),point(u,v2,t+1.22),point(u,v2,t-1.22),0x3e5357);
          }
        }
      }
      for(const side of [-1,1]){
        const t=side*(d*.5+.08),levels=min(5,max(1,Math.floor(eave/5)));
        for(let j=0;j<levels;j++){
          const v=1+j*(eave-1)/levels;
          const n=max(1,Math.floor(w/4.4));
          for(let i=0;i<n;i++){
            const u=w*((i+.5)/n-.5),e=v+min(2.6,(eave-1)/levels*.68);
            m.quad(point(u-1,v,t),point(u+1,v,t),point(u+1,e,t),point(u-1,e,t),
              (i+j+round(x))%5===0?0xffbf57:0x354349,1.17);
          }
        }
        if(zone==='quay'||zone==='civic'){
          const v=min(eave*.87,5);
          m.quad(point(-w*.51,v,t),point(w*.51,v,t),point(w*.51,v-.85,t+side*2),
            point(-w*.51,v-.85,t+side*2),tile);
        }
      }
    });
    m.stats.buildings++;
    lots.push({id,zone,x,z,w,d,h,y,yaw});
  }
  function plant(x,y,z,h,kind,key){
    const a=unit(key,round(x),round(z))*6;
    const conifer=kind==='fir',n=far?4:6;
    const ring=(v,r,lean=0)=>Array.from({length:n},(_,j)=>{
      const t=a+Math.PI*2*j/n+.13*v;
      return local(x+h*(cos(t)*r+lean),y+h*v,z+h*sin(t)*r);
    });
    const leaf=conifer?tint(0x123e3b,0x418668,a/6):kind==='larch'?
      tint(0xd98520,0xffdb45,a/6):tint(0x4b843f,0x94af4c,a/6);
    if(!far)m.loft([ring(-.12,.042),ring(.48,.026)],[0x6f4935]);
    if(far){
      const base=ring(conifer?.035:.39,conifer?.26:.35),top=local(x,y+h,z);
      if(!conifer)for(let i=0;i<n;i++)m.tri(base[i],base[(i+1)%n],local(x,y-.6,z),leaf,.77);
      for(let i=0;i<n;i++)m.tri(base[i],base[(i+1)%n],top,leaf);
    }else if(conifer){
      for(let j=0;j<3;j++){
        const v=.18+j*.22;
        m.loft([ring(v,.24-.04*j),ring(v+.39,.018,.035)],[tint(leaf,0x80a865,.14*j)]);
      }
    }else{
      m.loft([ring(.29,.21),ring(.53,.39,.05),ring(.82,.3,.09),ring(1,.09,.13)],[leaf,tint(leaf,0xcfce65,.18)]);
    }
  }
  function road(x,z,across,width,major){
    const u=across?10:0,v=across?0:10;
    const a=district(x,z),k=district(x+u,z+v),w=width/2;
    const wet=hydro(x+u/2,z+v/2).shore<21;
    const bridge=wet||across&&a.dx<144;
    if(!major&&b.r.plan.some(p=>p.kind==='hall'&&Math.hypot(p.x-x-u/2,p.z-z-v/2)<Math.hypot(p.w,p.d)*.61+10))return;
    const lift=(across?.19:0)+(major?.16:0);
    const point=(i,s,h=0)=>local(x+i*u+(across?0:s),(i?k:a).grade+lift+h,z+i*v+(across?s:0));
    const deck=(side,h)=>[point(0,-side,h),point(1,-side,h),point(1,side,h),point(0,side,h)];
    const [l,r,t,q]=deck(w,0);
    m.quad(l,r,t,q,bridge?0x946648:major?0xb29d83:0xd6be98);
    if(bridge){
      const [L,R,T,Q]=deck(w,-1.85);
      m.quad(l,L,R,r,0x726159);m.quad(q,t,T,Q,0x524747);m.quad(L,Q,T,R,0x665849);
      if((across?x:z)%40===0){
        const mid=point(0,0,-1.85);
        block(mid[0]+X,mid[1]-33,mid[2]+Z,across?3:width*.77,33,across?width*.77:3,0x866b57);
      }
      m.stats.bridges++;
      if(!far)for(const side of [-1,1]){
        const s=side*w;
        m.quad(point(0,s),point(1,s),point(1,s,1.2),point(0,s,1.2),0xc25738);
        if(major&&x%40===0&&across){
          const p=point(0,s);
          block(x,p[1],z+s,1.55,6,1.55,0x753526);
          block(x,p[1]+6,z+s,2.2,1.8,2.2,0xffc159);
        }
      }
    }else if(major&&!far)m.quad(point(0,-.25,.05),point(1,-.25,.05),point(1,.25,.05),point(0,.25,.05),0xf4da9f);
    // The mountain crossing has a closed crown and two open end portals.
    if(major&&across&&a.dx+(x<a.c?-5:5)>740&&a.dx+(x<a.c?-5:5)<860){
      const peak=i=>31+27*sin(Math.PI*(abs(x+i*10-a.c)-740)/120);
      const cross=i=>[-32,-13,-9,-7,7,9,13,32].map((s,j)=>
        point(i,s,[-2,peak(i),19,11,11,19,peak(i),-2][j]));
      for(const side of [-1,1]){
        const p=(i,s,h)=>point(i,side*s,h);
        m.quad(p(0,8,-2),p(1,8,-2),p(1,8,12),p(0,8,12),0x786960);
        m.quad(p(0,32,-2),p(1,32,-2),p(1,13,peak(1)),p(0,13,peak(0)),0x5f7449);
      }
      m.quad(point(0,-8,12),point(0,8,12),point(1,8,12),point(1,-8,12),0x544b46);
      for(const i of [0,1]){
        const row=cross(i);
        if([740,860].includes(abs(x+i*10-a.c))){
          const height=peak(i),sign=i?1:-1;
          // Tapered masonry archivolt. The arch follows the portal plane
          // and leaves the tunnel's full centreline clearance open.
          const stone=(j,r,shift)=>{
            const t=Math.PI*j/14;
            return point(i+sign*shift,r*cos(t),4.1+r*sin(t));
          };
          for(let j=0;j<14;j++){
            const color=j%2?0xf0d09a:0xd6ad81;
            const left=stone(j,7.72,.13),right=stone(j+1,7.72,.13);
            m.quad(left,right,stone(j+1,10.7,.13),stone(j,10.7,.13),color);
            m.quad(left,right,stone(j+1,7.72,0),stone(j,7.72,0),0x7a5243);
            m.quad(stone(j,10.7,.13),stone(j+1,10.7,.13),stone(j+1,10.7,0),stone(j,10.7,0),0x966e52);
          }
          for(const side of [-1,1]){
            const p=point(i+sign*.06,side*9,-.4);
            block(p[0]+X,p[1],p[2]+Z,1.68,4.8,3.4,0xe3bc84);
            block(p[0]+X,p[1]+4.8,p[2]+Z,2.32,1.1,3.8,0xa14d34);
          }
          for(const side of [-1,1]){
            const p=(s,h)=>point(i,side*s,h);
            m.quad(p(8,-2),p(32,-2),p(13,height),p(8,12),0x937e64);
          }
          m.quad(point(i,-8,12),point(i,8,12),row[6],row[1],0xa79679);
        }
      }
      m.quad(cross(0)[1],cross(0)[6],cross(1)[6],cross(1)[1],0x84934e);
    }
  }
  function settlement(){
    if(!b.town)return;
    m.patch('road',()=>{
      for(let i=0;i<size;i+=10)for(let j=0;j<size;j+=10){
        const x=X+i,z=Z+j,a=district(x,z);
        const {dx,dz,depth,extent}=a;
        if(dz===0)road(x,z,true,13,true);
        else if(dz<=depth&&dz%110===0&&abs(x+5-a.c)>=170&&abs(x+5-a.c)<=extent)road(x,z,true,8,false);
        if(dx===170)road(x,z,false,12,true);
        else if(dx>170&&dx<=extent&&(dx-170)%110===0&&abs(z+5-a.cz)<=depth)road(x,z,false,8,false);
      }
    });
    // Four perimeter frontages leave a courtyard. Every building has an
    // address on the loop or the arterial, including the smallest hamlet.
    const c=station(X+110,basinWidth),cz=station(Z+110);
    for(const side of [-1,1])for(let col=0;col<6;col++)for(let row=-4;row<4;row++){
      const cx=c+side*(225+110*col),bz=cz+55+row*110;
      if(cx<X-55||cx>X+275||bz<Z-55||bz>Z+275)continue;
      const plot=district(cx,bz);
      if(!plot.inside)continue;
      const market=col===0&&row===0;
      for(let j=0;j<4;j++)for(let i=0;i<3;i++){
        const along=(i-1)*26,edge=33;
        const x=cx+[along,edge,along,-edge][j],z=bz+[-edge,along,edge,along][j];
        if(x<X||x>=X+size||z<Z||z>=Z+size||j%2&&i!==1)continue;
        if(market&&j!==2||b.r.plan.some(p=>Math.hypot(p.x-x,p.z-z)<max(p.w,p.d)*.78+18))continue;
        const a=district(x,z),q=unit(x,z,427);
        if(q>b.r.settlement*(a.zone==='farm'?.47:1)||hydro(x,z).shore<48)continue;
        const w=14+8*unit(x,z,428),d=12+7*unit(x,z,431);
        const h=(a.zone==='farm'?8:11+3*a.rank)+unit(x,z,429)*(a.zone==='quay'?19:9);
        house(x,a.grade-1,z,w,d,h,j*Math.PI/2,a.zone);
      }
      if(!market&&cx>=X&&cx<X+size&&bz>=Z&&bz<Z+size&&hydro(cx,bz).shore>48&&
          !b.r.plan.some(p=>Math.hypot(p.x-cx,p.z-bz)<max(p.w,p.d)+30)){
        if(plot.zone==='farm'){
          for(let j=-3;j<=3;j++)
            block(cx,plot.grade-1.2,bz+j*4,32,.8,3.5,j%2?0x909940:0xb5b458);
        }else{
          for(let j=-1;j<=1;j++)plant(cx+9*j,plot.grade-1.4,bz+7*sin(j*7),9+unit(cx,bz,j)*6,'woodland',17);
        }
      }
      if(market&&cx>=X&&cx<X+size&&bz>=Z&&bz<Z+size&&hydro(cx,bz).shore>48&&
        !b.r.plan.some(p=>Math.hypot(p.x-cx,p.z-bz)<max(p.w,p.d)+20)){
        block(cx,plot.grade-2,bz,74,1.45,42,0xe0c7a4);
        house(cx,plot.grade-.6,bz,16,16,48+plot.rank*14,0,'landmark');
      }
    }
  }
  return {house,plant,settlement,block,lots};
}
