import {size, mix, ease} from './field.js';
import {tint} from './mesh.js';

// One shared bed, a vaulted underside and a weathered plateau. Only the
// annulus is reparameterised at a sinkhole. Tile edges are never displaced.
export function strata(f, x, z) {
  const regional = f.noise(x,z,1.6,443);
  const detail = f.noise(x,z,.38,92);
  const relief = regional + .41*detail + .12*f.noise(x,z,.125,93);
  const valley = Math.abs(f.noise(x,z,2.4,801)-.51);
  const divide = ease(Math.min(1,3.2*valley));
  const scarp = 22*ease(Math.min(1,Math.max(0,(detail-.48)*6)));
  const vault = 248+42*relief;
  return {bed:-46+48*relief, vault, surface:vault+45+divide*(86+scarp)+18*detail};
}

export function karst({f,x,z,r,basin,m}) {
  // The departure well and the next sink one catchment upstream form a
  // climb, a crossing over the watershed and a separate return dive.
  const main = basin.port || (basin.dx===0 && basin.dz===-2);
  const shaft = main || r(38)>.60;
  const wide = main || (shaft && r(39)>.64);
  const n=16;
  const sample=(u,v)=>strata(f,x+u/size,z+v/size);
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
  const start=wide?2:4,end=n-start;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const points=[grid[i][j],grid[i][j+1],grid[i+1][j+1],grid[i+1][j]];
    skin(...points,'bed');
    if(!shaft || i<start || j<start || i>=end || j>=end){
      skin(...points,'vault');
      skin(...points,'surface');
    }
  }
  if(shaft) {
    const side=end-start;
    const rim=[];
    for(let k=0;k<4*side;k++){
      const i=k%side, edge=Math.floor(k/side);
      const [u,v]=[[start,start+i],[start+i,end],[end,end-i],[end-i,start]][edge];
      const outer=grid[u][v];
      const theta=Math.atan2(v-n/2,u-n/2);
      const wave=1+.055*Math.sin(3*theta+6*r(47))+.036*Math.cos(5*theta+6*r(48));
      const dx=(wide?59:37)*wave*Math.cos(theta);
      const dz=(wide?71:43)*wave*Math.sin(theta);
      const a=110+dx,b=110+dz;
      const lip={u:a,v:b,...sample(a,b)};
      const layer=(t,w)=>[110+dx*w,mix(lip.vault,lip.surface,t),110+dz*w];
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
    m.hint([110,sample(110,110).surface,110],'route');
  }
  return {shaft,wide,sample};
}
