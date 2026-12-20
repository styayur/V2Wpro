import {grove} from './genesis.js';
import {size, mix, ease} from './field.js';
import {tint} from './mesh.js';

// One shared bed, a vaulted underside and a weathered plateau. Only the
// annulus is reparameterised at a sinkhole. Tile edges are never displaced.
export function strata(f, x, z, {scale,relief:amplitude,valley:cut}) {
  x/=scale; z/=scale;
  const regional = f.noise(x,z,1.6,443);
  const detail = f.noise(x,z,.38,92);
  const relief = regional + .41*detail + .12*f.noise(x,z,.125,93);
  const valley = Math.abs(f.noise(x,z,2.4,801)-.51);
  const divide = ease(Math.min(1,3.2*valley/cut));
  const scarp = 22*ease(Math.min(1,Math.max(0,(detail-.48)*6)));
  const vault = 248+42*relief;
  return {bed:-46+48*relief, vault, surface:vault+45+amplitude*(divide*(86+scarp)+18*detail)};
}

export function karst({f,x,z,r,basin,m,settings,outlook}) {
  // The departure well and the next sink one catchment upstream form a
  // climb, a crossing over the watershed and a separate return dive.
  const main = basin.dx===0 && (basin.port || basin.dz===-2);
  // Satellite dolines follow drainage depressions. Sideways take-off
  // clearance in a transfer basin need not imply three parallel shafts.
  const drainage=f.noise(x+.5,z+.5,1.55,801);
  const shaft=main || (!basin.port && r(38)>1-settings.shafts*(.88-.64*drainage));
  const wide=main || (shaft && r(39)>.70);
  const n=16;
  const sample=(u,v)=>strata(f,x+u/size,z+v/size,settings);
  const grid=Array.from({length:n+1},(_,i)=>Array.from({length:n+1},(_,j)=>{
    const u=i*size/n,v=j*size/n;
    return {u,v,...sample(u,v)};
  }));
  function skin(a,b,c,d,key) {
    const slope=Math.max(Math.abs(a[key]-b[key]), Math.abs(a[key]-d[key]));
    const p=t=>[t.u,t[key],t.v];
    const rock=tint(0x685a66,0xba8a68,Math.min(1,Math.max(0,(a.surface-315)/140)));
    const turf=tint(0x4b7970,0xb7b475,f.noise(x+a.u/size,z+a.v/size,.62,17));
    const color=key==='bed'?tint(0x1e3550,0x467475,(a.bed+48)/80)
      :key==='vault'?tint(0x302e49,0x49566b,(a.vault-248)/68)
      :tint(turf,rock,ease(Math.min(1,slope/11)));
    m.quad(p(a),p(b),p(c),p(d),color);
  }
  const start=2,end=n-start;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const points=[grid[i][j],grid[i][j+1],grid[i+1][j+1],grid[i+1][j]];
    skin(...points,'bed');
    if(!shaft || i<start || j<start || i>=end || j>=end){
      skin(...points,'vault');
      skin(...points,'surface');
      if (!outlook && i>0 && j>0 && i<n-1 && j<n-1)
        grove(m,points[0],points[1],points[2],f,x,z,size,settings.forest);
    }
  }
  if(shaft) {
    const side=end-start;
    const rim=[];
    const extent=wide?16:29;
    const cx=main?110:110+(2*r(245)-1)*extent;
    const cz=main?110:110+(2*r(246)-1)*extent;
    const long=main?71:wide?48+10*r(88):32+11*r(88);
    const short=main?59:wide?32+12*r(89):20+10*r(89);
    const angle=main?0:Math.PI*(r(240)+drainage);
    for(let k=0;k<4*side;k++){
      const i=k%side, edge=Math.floor(k/side);
      const [u,v]=[[start,start+i],[start+i,end],[end,end-i],[end-i,start]][edge];
      const outer=grid[u][v];
      // March in polar order about the displaced centre. Both the
      // ellipse and its scalloped lip stay strictly inside the grid cut.
      const theta=Math.atan2(outer.v-cz,outer.u-cx);
      const wave=1+.055*Math.sin(3*theta+6*r(47))+.036*Math.cos(5*theta+6*r(48));
      const radius=wave/Math.hypot(Math.cos(theta-angle)/short,Math.sin(theta-angle)/long);
      const dx=radius*Math.cos(theta),dz=radius*Math.sin(theta);
      const a=cx+dx,b=cz+dz;
      const lip={u:a,v:b,...sample(a,b)};
      const layer=(t,w)=>[cx+dx*w,mix(lip.vault,lip.surface,t),cz+dz*w];
      rim.push({outer,lip,wall:[layer(0,1),layer(.09,.94),layer(.12,.94),
        layer(.49,.99),layer(.65,.95),layer(.91,.98),layer(1,1)]});
    }
    const bands=[0x6d515c,0xeab77d,0x584255,0x765663,0x956f64,0xbba27d];
    for(let i=0;i<rim.length;i++){
      const a=rim[i], b=rim[(i+1)%rim.length];
      for(const key of ['vault','surface'])skin(a.outer,b.outer,b.lip,a.lip,key);
      for(let j=0;j<bands.length;j++)
        m.quad(a.wall[j],b.wall[j],b.wall[j+1],a.wall[j+1],bands[j],j===1?1.55:1);
    }
    m.hint([cx,sample(cx,cz).surface,cz],'route');
  }
  return {shaft,wide,sample};
}
