import {size,tau} from './field.js';
import {tint} from './mesh.js';

// Quay structures are world geometry. The near packet feeds both the renderer
// and the host's contact queries. The sea skin is the only visual-only layer.
export function coastalStructures(ctx){
  const {m,r,f,x,z,X,Z,theme,far,path,envelope,sample,lots,trace,patch,details}=ctx;
  const {verticality=1,age=0}=ctx.form??{};
  const industrial=theme==='shipyard',alpine=theme==='highport';
  const unit=(i,k)=>f.unit(x,z,i,k);
  const slate=0x284557,jade=0x518f94,foam=0xe7e4ce,brass=0xf7b35f;
  const accent=industrial?0xe35542:alpine?0xf29146:0xf4cb74;
  const ring=(u,h,v,w,d)=>[[u-w,h,v-d],[u+w,h,v-d],[u+w,h,v+d],[u-w,h,v+d]];
  function block(u,y,v,w,h,d,color){
    m.loft([ring(u,y,v,w/2,d/2),ring(u,y+h,v,w/2,d/2)],[color]);
  }
  // Prismatic bars between arbitrary endpoints, including vertical supports.
  function bar(a,b,radius,color,end=radius){
    const [dx,dy,dz]=b.map((t,k)=>t-a[k]),l=Math.hypot(dx,dy,dz),n=Math.hypot(dx,dz);
    const u=n?[dz/n,0,-dx/n]:[1,0,0];
    const w=[dy*u[2]/l,(dz*u[0]-dx*u[2])/l,-dy*u[0]/l];
    const section=(p,r)=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([s,t])=>p.map((v,k)=>v+r*(s*u[k]+t*w[k])));
    m.loft([section(a,radius),section(b,end)],[color]);
  }
  function tower(u,y,v,w,h,d,i){
    const walls=tint(tint(slate,jade,unit(i,134)),0xba8462,age*.8);
    const roof=tint(unit(i,91)>.5?brass:foam,0x844e41,age);
    // Increasing age replaces selected mid-rise blocks with paired gables.
    // Use a stable lot rank instead of making the entire district switch era
    // on one threshold. Keep the roof inside the original lot footprint.
    if(age>unit(i,710)){
      const eave=h*(.84-.19*age);
      block(u,y,v,w,eave,d,walls);
      for(const sign of [-1,1]){
        const a=u+sign*w*.25;
        m.loft([ring(a,y+eave,v,w*.25,d*.5),ring(a,y+h,v,w*.025,d*.5)],[roof,brass]);
        if(!far)block(a,y+eave*.12,v+d*.47,w*.24,eave*.6,d*.08,slate);
      }
      m.stats.buildings++;return;
    }
    if(industrial&&h<36&&unit(i,50)<.55){
      // Sawtooth skylights, with a high face toward the loading apron.
      block(u,y,v,w,.7*h,d,walls);
      for(const s of [-1,1]){
        const a=u+s*w*.25;
        m.loft([ring(a,y+.7*h,v,.25*w,.5*d),ring(a+w*.16,y+h,v,.082*w,.5*d)],[s<0?foam:jade]);
      }
      block(u,y+.08*h,v+d*.49,w*.55,h*.46,1,slate);
      m.stats.buildings++;return;
    }
    if(alpine&&h>51){
      const s=Math.sign(110-u)||1;
      const tiers=[[0,1,0],[.39,1,.04],[.43,.7,.05],[.75,.7,.12],[.79,.48,.13],[.99,.48,.18],[1,.45,.18]];
      m.loft(tiers.map(([q,k,l])=>ring(u+s*l*w,y+q*h,v,k*w*.5,k*d*.5)),[walls,foam,slate,brass,walls,foam]);
      if(!far){
        for(const side of [-1,1])bar([u,w*.17+y,v+side*d*.48],[u+s*w*.18,y+h,v+side*d*.24],.92,roof,.48);
        block(u+s*w*.18,y+h,v,w*.27,4,d*.24,jade);
      }
      m.stats.buildings++;return;
    }
    const levels=[[0,1],[.14,1],[.17,.86],[.75,.86],[.8,.72],[.98,.72],[1,.65]];
    const rings=levels.map(([t,q])=>ring(u+w*t*.06,y+t*h,v,q*w*.5,q*d*.5));
    m.loft(rings,[slate,roof,walls,foam,walls,accent]);
    if(!far){
      for(let k=.28;k<.74;k+=.13)block(u+w*k*.06,y+k*h,v,w*.88,.65,d*.88,k>.5?brass:jade);
      if(h>52)bar([u,y+h,v],[u,y+h+12,v],.7,accent,.19);
    }
    m.stats.buildings++;
  }
  function turbine(u,y,v,i){
    const hub=Math.max(y,0)+54+42*unit(i,700),phase=tau*unit(i,702);
    bar([u,y-12,v],[u,hub,v],3.2,foam,1.4);
    block(u,hub-2,v,8,4,4,jade);
    for(let j=0;j<3;j++){
      const a=phase+j*tau/3;
      const point=(s,t)=>[u+5,hub+s*Math.sin(a)+t*Math.cos(a),v+s*Math.cos(a)-t*Math.sin(a)];
      bar(point(0,0),point(8,1.5),.81,accent,1.5);
      bar(point(8,1.5),point(32,-1),1.5,foam,.28);
    }
  }
  function crane(u,y,v,dir){
    const top=y+48;
    for(const s of [-1,1]){
      bar([u+6*s,y,v-8],[u+3*s,top,v],2.3,accent,1.58);
      bar([u+6*s,y,v+8],[u+3*s,top,v],2.3,accent,1.58);
      if(!far)bar([u+4*s,y+14,v-6],[u+4*s,y+14,v+6],1,foam);
    }
    const span=dir*24;
    bar([u-span*.5,top,v],[u+span,top,v],2,accent);
    block(u-span*.35,top-6,v,9,8,7,jade);
    bar([u,top,v],[u,top+11,v],1.15,accent);
    for(const t of [-.49,.94])bar([u+span*t,top,v],[u,top+11,v],.44,foam);
    if(!far){
      bar([u+span*.75,top,v],[u+span*.75,y+22,v],.33,slate);
      block(u+span*.75,y+19,v,2,3,6,brass);
    }
  }
  function drydock(u){
    const bed=-5;
    m.loft([ring(u,bed,110,7,50),ring(u,0,110,11,64),ring(u,5,110,12,69)], [0x934749,slate,foam]);
    // Tapered high bow and aft bridge.
    m.loft([ring(u,5,161,12,18),ring(u,9,169,6,15)],[jade,foam]);
    tower(u,5,56,16,17,16,32);
    for(let i=0;i<4;i++){
      const v=83+i*18;
      block(u,5,v,18,6,16,i%2?jade:accent);
      if(!far)for(let j=-2;j<=2;j++)block(u+j*3.6,10,v,2.8,2,15,i%2?foam:brass);
    }
    for(const side of [-1,1]){
      block(u+side*16,-22,110,3,30,172,foam);
      if(!far)for(let i=0;i<7;i++)block(u+side*16,8,38+i*24,3,1,12,brass);
    }
  }
  const {railHeight,freight}=ctx;
  const crossing=(z===0||f.unit(0,z,509)<(alpine?.5:industrial?.32:.19))&&Math.abs(x)<=1;
  if(x===0){
    const stations=[];
    for(let j=0;j<=22;j++){
      const [u,h,station]=path(Z+10*j);
      const p=[u,h-envelope.drop,10*j],w=envelope.halfWidth*(1+.08*Math.cos(station/97));
      stations.push({p,w});
      if(j%11===0)m.hint(p,j?'surface':'socket');
      if(j)trace.push({kind:'routes',a:path(station-10),b:[u,h,station]});
    }
    patch('deck',0,()=>m.ribbon(stations,[
      [-1,0,accent],[-.92,0,0x456678],[-.055,0,0x629397],[.055,0,0x456678],[.92,0,brass],
      [1,0,slate],[.79,-2.6,0x243951],[-.79,-2.6,slate]
    ]));
    for(const k of [4,16]){
      const {p:[u,h,v],w}=stations[k];
      patch('pier',k,()=>m.loft([
        ring(u,-25,v,5,5),ring(u,h-7,v,2.2,2.2),ring(u,h-2.6,v,w*.65,3)
      ],[slate,jade]));
    }
    const local=r.districts.find(d=>d.x===x&&d.z===z)?.intensity??r.industry;
    // Leave a second, surface-level shipping lane west of the glide deck.
    for(const side of [-1,1]){
      const u=110+side*91;
      if(industrial&&local>.46&&!crossing&&unit(side,808)<.47){
        patch('drydock',side,()=>drydock(u));
      }else if(local>.46){
        patch('quay',side,()=>{
          block(u,-21,110,30,26,205,slate);
          block(u,5,110,31,1.7,206,foam);
          const bays=Math.floor(174/r.baySpacing);
          for(let i=0;i<bays;i++){
            const v=20+(i+.5)*r.baySpacing;
            if(crossing&&Math.abs(v-95)<21)continue;
            if(industrial&&(i+z+side)%3===0)crane(u,6.7,v,-side);
            else tower(u,6.7,v,19,(10+unit(i+side*200,4)*local*(alpine?103:24))*verticality,r.baySpacing*.67,i);
          }
        });
      }else if(unit(side,901)<.77)patch('wind',side,()=>turbine(u,0,154,side));
    }
  }
  if(crossing){
    const v=95,h=railHeight(Z+v);
    patch('crossing',0,()=>{
      const a=x===-1?110:0,b=x===1?110:size;
      block((a+b)/2,h,v,b-a,4,12,slate);
      for(const side of [-1,1])block((a+b)/2,h+4,v+side*5,b-a,1.4,2,accent);
      if(x===0)for(const side of [-1,1]){
        const u=110+side*77;
        for(const dz of [-7,7]){
          bar([u,-22,v+dz],[u,h+52,v+dz],3,foam,1.62);
          for(let i=1;i<=(far?2:5);i++){
            const tip=u-side*(far?35:14)*i;
            bar([u,h+50,v+dz],[tip,h+4,v+dz*.72],.33,accent);
          }
        }
        block(u,h+49,v,4,4,17,accent);
      }
      m.stats.bridges++;
    });
  }
  // The grade-separated shore tram crosses the same world stations on both
  // sides. A bridge ends at the matching stop, including on negative tiles.
  if(Math.abs(x)===1){
    const stops=Array.from({length:23},(_,i)=>({p:[110,railHeight(Z+i*10)+4,10*i],w:6}));
    patch('tram',0,()=>m.ribbon(stops,[[-1,0,brass],[-.82,0,jade],[.82,0,brass],[1,0,slate],[1,-3,slate],[-1,-3,slate]]));
    patch('tramPier',0,()=>{
      for(const i of [3,10,17])bar([110,-90,i*10],stops[i].p,3,slate);
    });
  }
  if(x===0)return;
  if(freight){
    patch('inlandFreight',0,()=>{
      const stops=freight.path.map(({u,h,v})=>({p:[u,h,v],w:4,dx:0,dz:1}));
      const profile=[[-1,0,brass],[-.88,0,slate],[-.06,0,foam],[.06,0,slate],[.88,0,brass],[1,0,jade],[1,-2,slate],[-1,-2,jade]];
      // The same cross-section at either LOD. Ribbons run in X here.
      m.ribbon(stops,profile);
      // Cut-and-cover gallery in steep terrain. The same open section
      // continues across a cell edge when the original ground is high.
      let covered=[];
      const close=()=>{
        if(covered.length>1){
          m.ribbon(covered,[[-1,0,slate],[-1,9,jade],[-.65,12,foam],[.65,12,foam],
            [1,9,slate],[1,0,slate],[.78,0,jade],[.78,8,slate],[.55,10,slate],
            [-.55,10,slate],[-.78,8,jade],[-.78,0,jade]]);
          details.subterranean++;
        }
        covered=[];
      };
      for(const [i,{u,v,h,base:ground}] of freight.path.entries()){
        const inside=ground>h+12,last=freight.path[i-1];
        if(last&&inside!==(last.base>last.h+12)){
          const p=stops[i].p.map((a,k)=>(a+stops[i-1].p[k])/2);
          covered.push({...stops[i],p,w:8});
          if(!inside)close();
        }
        if(inside)covered.push({...stops[i],w:8});
        const base=Math.min(ground,h-3);
        if(!i||i===stops.length-1){
          if(u>0&&u<size&&!(Math.abs(x)===1&&u===110)){
            block(u,base-6,v,13,h-base+6,16,slate);
            block(u,h,v+6,10,1,2,brass);
          }
        }else if(base<h-2){
          bar([u,base-10,v],[u,h-2,v],1.7,jade,1.2);
          block(u,h-3,v,4,1,7,slate);
        }
      }
      close();
    });
  }
  const n=Math.max(2,Math.floor(200/r.baySpacing)),pitch=200/n;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=i+n*j,u=10+(i+.5)*pitch,v=10+(j+.5)*pitch;
    if(Math.abs(x)===1&&Math.abs(u-110)<pitch*.5+9||crossing&&Math.abs(v-95)<pitch*.5+6)continue;
    const a=sample(X+u,Z+v),y=a.height;
    const grades=[[-1,0],[0,-1],[0,1],[1,0]].map(([du,dv])=>sample(X+u+du*10,Z+v+dv*10).height);
    const slope=Math.max(...grades.map(h=>Math.abs(h-y)))/10;
    const gap=freight?.distance(u,v)??Infinity;
    if(gap<pitch*.68+10)continue;
    const growth=freight?1+.8*Math.exp(-gap/70):1;
    const chance=a.pressure*growth/(1+slope*.55);
    if(y>1&&unit(k,21)<chance){
      const base=Math.max(y,...grades)+1,w=pitch*(.48+unit(k,54)*.27),d=pitch*.68;
      const h=(.23+unit(k,87)**2)*(alpine?141:industrial?67:34)*(.6+a.pressure*.54)*verticality;
      const zone=industrial&&a.access>.54?'foundry':alpine?'terrace':'village';
      patch(zone,k,()=>{
        const root=Math.min(y,...grades)-9;
        block(u,root,v,w+2,base-root,d+2,slate);
        if(zone==='foundry'&&gap>28&&unit(k,133)>.55)crane(u,base,v,u<26?1:u>194?-1:x<0?1:-1);
        else tower(u,base,v,w,h,d,k);
      });
      lots.push({id:[theme,ctx.seed,zone,x,z,k].join('.'),zone,x:X+u,y:base,z:Z+v,w,d,h,yaw:0});
    }else if(y<-5&&gap>37&&v>36&&v<184&&i%3===1&&j%3===1&&unit(k,43)<(industrial?.14:.76)){
      patch('wind',k,()=>turbine(u,y+7,v,k));
    }else if(y>3&&slope<2.3&&unit(k,24)<r.canopy*a.moisture*1.38*(a.basin?Math.min(1,a.temperature*2):1)){
      if(far&&k%3)continue;
      patch('grove',k,()=>{
        for(let l=0;l<(far?1:3);l++){
          const a=u+(unit(k,50+l)-.5)*pitch*.7,b=v+(unit(k,65+l)-.5)*pitch*.7;
          const root=sample(X+a,Z+b).height-3,h=10+unit(k,92+l)*17;
          const leaf=tint(0x14585a,alpine?0xf29162:0x8dba75,unit(k,l)*.83);
          m.loft([ring(a,root,b,2,2),ring(a,root+h*.5,b,3.7,3.7),ring(a+.8,root+h,b,.32,.32)],[jade,leaf]);
          details.trees++;
        }
      });
    }
  }
}
