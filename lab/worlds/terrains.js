import { rng } from "../core/rng.js";
import { madd, norm, sub } from "../core/vec.js";
import { loft, skin, stationFrames, supportRibbon } from "./loft.js";

// A route can also be left. Caverns have open windows to adjacent chambers,
// while the sky islands provide uncharted surfaces above and below the spans.
const finish = (color,glow=.06) => ({color,glow,roughness:.82});
const ring = ([x,y,z],r,dy,n=9,phase=0) => Array.from({length:n},(_,i)=>{
  const a=2*Math.PI*i/n+phase;
  return [x+r*Math.cos(a),y+dy,z+r*Math.sin(a)];
});
function offset(frame,u,v) {
  const p=madd(frame.p,frame.right,u);
  p[1]+=v;
  return p;
}

function cavern(ctx,frames,route) {
  const {r,field,solid,paint,mark}=ctx;
  const period=r.int(5,8);
  // Each vault is its own open-ended arch. Caps close the rock wall only.
  // Bounding cylinders exclude unrelated routes before building any ribs.
  for (let i=4, k=0;i+5<frames.length;i+=5,k++) {
    const mid=frames[i+2].p;
    const radius=r.range(19,29);
    if ((k+1)%period===0 || field.discDistance(mid, radius+25,mid[1]+60,mid[1]-35,route.id,4)<8) continue;
    const section=(f,scale,thickness)=>{
      const arc=[];
      for(let j=0;j<=10;j++) {
        const angle=(j/10*1.22-.11)*Math.PI;
        arc.push(offset(f,Math.cos(angle)*radius*scale,Math.sin(angle)*radius*scale*1.09));
      }
      // Four-sided sections of a rock rib, traversed in angular order.
      return arc.map((p,j)=>{
        const a=(j/10*1.22-.11)*Math.PI;
        const outer=offset(f,Math.cos(a)*(radius*scale+thickness),Math.sin(a)*(radius*scale*1.09+thickness));
        return [p,outer];
      });
    };
    const sections=[section(frames[i],1,5),section(frames[i+2],r.range(.92,1.2),9),section(frames[i+5],1,5)];
    for(let j=0;j<10;j++) {
      const rock=loft(sections.map(s=>[...s[j],s[j+1][1],s[j+1][0]]));
      solid("basalt","OBSTACLE",rock,j%3===1?"shale":"rock");
    }
    const f=frames[i+2];
    const glow=r.chance(.75)?"aqua":"amber";
    for (const side of [-1,1]) {
      const h=r.range(3,17), p=offset(f,side*radius*.78,-8);
      const crystal=loft([ring(p,2.4,0,5),ring(p,1.8,h*.68,5),ring(p,.18,h,5)]);
      solid("crystal","OBSTACLE",crystal,glow);
    }
    if (k%3===0) {
      const tip=offset(f,r.range(-5,5),radius*.73);
      const spike=loft([ring(tip,.25,0,6),ring(tip,2.4,6,6),ring(tip,3.6,19,6)]);
      solid("tooth","OBSTACLE",spike,"shale");
      mark(tip,"vault");
    }
    for(let j=0;j<10;j++) {
      const a=sections[0][j][0],b=sections[0][j+1][0];
      const rib=(p)=>[madd(p,f.t,-.26),madd(p,f.t,.26),
        madd(madd(p,f.t,.26),norm(sub(f.p,p)),.45),madd(madd(p,f.t,-.26),norm(sub(f.p,p)),.45)];
      paint(loft([rib(a),rib(b)]),glow);
    }
  }
}

function archipelago(ctx,frames,route) {
  const {r,field,solid,paint,mark}=ctx;
  const stride=r.int(23,34);
  for(let i=10;i<frames.length;i+=stride) for(const side of [1,-1]) {
    const radius=r.range(29,74), depth=r.range(42,152);
    const p=offset(frames[i],side*(radius+r.range(24,96)),r.pick([-72,-32,-7,19,48,78]));
    // All tiers, beacon and pendant are inside the tested cylinder.
    if (field.discDistance(p,radius+1,p[1]+29,p[1]-depth,undefined,4)<8) continue;
    const phase=r.next()*Math.PI;
    const layer=(scale,y)=>ring(p,scale*radius,y,11,phase);
    const body=loft([layer(.08,-depth),layer(.38,-depth*.48),layer(.93,-16),layer(1,-6),layer(.91,-2)]);
    solid("island","OBSTACLE",body,"basalt");
    const cap=loft([layer(.91,-2),layer(.99,-.9),layer(.94,0)]);
    solid("mesa","SURFACE",cap,"meadow");
    paint(loft([layer(1.006,-6.5),layer(1.006,-5.6)]),"edge");
    const spire=madd(p,frames[i].t,radius*.57);
    const tower=loft([ring(spire,4,0,6),ring(spire,2.2,15,6),ring(spire,.22,28,6)]);
    solid("sunstone","OBSTACLE",tower,"saffron");
    mark(spire,"sunstone");
    // A narrow hanging waterfall has no collision and can be flown through.
    const lip=offset({...frames[i],p},-side*.91*radius,0);
    const fall=loft([ring(lip,1.1,-depth*1.38,6),ring(lip,2.7,-20,6),ring(lip,3.2,-1,6)]);
    paint(fall,"fall");
  }
}

function terrain(skeleton,{field,limits},id,scatter) {
  const r=rng(skeleton.seed,id),drop=limits.supportDropM;
  const skins=[],solids=[],anchors=[],buildings=[],landmarks=[];
  const routes=skeleton.edges.map(({id,points})=>({id,points,surfaceId:"span-"+id}));
  const paint=(geometry,material)=>skins.push({material,geometry:skin(geometry)});
  const solid=(name,role,geometry,material)=>{
    solids.push({id:name+"-"+solids.length,role,geometry});
    paint(geometry,material);
  };
  const mark=(p,kind)=>{
    const id=kind+"-"+landmarks.length;
    landmarks.push({id,kind,p});
    buildings.push({id,kind,position:p});
    anchors.push({id,kind:"landmark",position:p,capabilities:["scout","guide"]});
  };
  for (const route of routes) {
    const p=route.points;
    const extend=(a,b)=>madd(a,norm(sub(a,b)),1.6);
    const frames=stationFrames([extend(p[0],p[1]),...p,extend(p.at(-1),p.at(-2))]);
    const widths=field.widths(frames,{drop,thickness:1.2,maxHalf:scatter===cavern?24:11,
      clearance:limits.obstacleClearanceM,allowance:2,exclude:route.id});
    const deck=supportRibbon(frames,widths,{drop,thickness:1.2});
    solids.push({id:route.surfaceId,role:"SURFACE",geometry:deck});
    paint(deck,"deck");
    for(const side of [1,-1]) {
      const trim=loft(frames.map((f,i)=>{
        const u=side*widths[i][side===1?1:0];
        return [offset(f,u,-drop+.05),offset(f,u-side*.46,-drop+.05),
          offset(f,u-side*.46,-drop-.36),offset(f,u,-drop-.36)];
      }));
      paint(trim,"edge");
    }
    anchors.push({id:"line-"+route.id,kind:"route",position:p[Math.floor(p.length/2)],capabilities:["glide","guide"]});
    scatter({field,r,paint,solid,mark},frames,route);
  }
  // Junction platforms let the player rejoin a different arm under control.
  for (const node of skeleton.nodes) {
    const [x,y,z]=node.p, base=[x,y-drop-.12,z];
    const radius=node.degree>=3?44:24;
    if (field.discDistance(base,radius,base[1],base[1]-2)<limits.obstacleClearanceM+.51) continue;
    solid("port","SURFACE",loft([ring(base,radius*.78,-2,16),ring(base,radius,0,16)]),"deck");
  }
  const summit=routes.flatMap(r=>r.points).reduce((a,b)=>a[1]>b[1]?a:b);
  const beacon=madd(summit,[0,1,0],65);
  solid("beacon","OBSTACLE",loft([ring(beacon,.5,-9),ring(beacon,7,0),ring(beacon,.5,12)]),"edge");
  mark(beacon,"beacon");
  const spawn={position:madd(routes[0].points[0],[0,1,0],4),toward:routes[0].points[12]};
  return {solids,skins,anchors,buildings,landmarks,spawn,routes};
}

export const subterra={
  id:"luminous-subterra",name:"Luminous Subterra · 光脉地窟",method:"lsystem",
  materials:{deck:finish("#345076"),rock:finish("#192549"),shale:finish("#514783"),
    edge:finish("#63f6e4",.85),aqua:finish("#2aeec7",1.2),amber:finish("#fd957e",.9)},
  build(s,c){return terrain(s,c,this.id,cavern);}
};
export const islands={
  id:"celestial-archipelago",name:"Celestial Archipelago · 天穹群岛",method:"ridge",
  materials:{deck:finish("#dfb473"),basalt:finish("#474174"),meadow:finish("#65c6a7"),
    edge:finish("#fff2a3",.66),saffron:finish("#ff7441",.3),fall:finish("#87e7fa",.4)},
  build(s,c){return terrain(s,c,this.id,archipelago);}
};
