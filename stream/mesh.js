import {tau, mix, size, hash} from './field.js';

const linear = Float32Array.from({length:256},(_,i)=>i<=10 ? i/3294.6 : ((i/255+.055)/1.055)**2.4);
export const tint = (a,b,t) => (Math.round(mix(a>>16,b>>16,t))<<16) |
  (Math.round(mix(a>>8&255,b>>8&255,t))<<8) | Math.round(mix(a&255,b&255,t));

export function mesh(theme,seed,x,z,outlook=false) {
  const positions=[], colors=[], spans=[], hints=[];
  const id = [theme,seed,x,z].join('.');
  const stats = {bridges:0,islands:0,buildings:0};
  function vertex(p,c,light) {
    positions.push(p[0],p[1],p[2]);
    colors.push(linear[c>>16]*light,linear[c>>8&255]*light,linear[c&255]*light);
  }
  function tri(a,b,c,color,light=1) {
    vertex(a,color,light); vertex(b,color,light); vertex(c,color,light);
  }
  function quad(a,b,c,d,color,light=1) {
    tri(a,b,c,color,light); tri(a,c,d,color,light);
  }
  function patch(name,draw) {
    const first=positions.length/3;
    draw();
    spans.push({first,end:positions.length/3,id:theme+'.'+seed+'.'+name});
  }
  function hint(p,kind='route') {
    hints.push({id:id+'.'+hints.length,kind,position:{x:x*size+p[0],y:p[1]+6,z:z*size+p[2]}});
  }
  // Loft between arbitrary nested polygon rings. Points may lean or flare
  // independently, producing faceted strata, basalt fins and wind-bent crowns.
  function loft(rings,palette,glow=1) {
    if(outlook && rings.length>4) rings=[rings[0],rings[1],rings.at(-3),rings.at(-1)];
    const n=rings[0].length;
    for(let k=1;k<rings.length;k++) {
      const a=rings[k-1], b=rings[k], color=palette[(k-1)%palette.length];
      for(let j=0;j<n;j++) {
        const i=(j+1)%n;
        quad(a[j],a[i],b[i],b[j],color,glow*(.78+.22*((j*7+k*3)%11)/10));
      }
    }
    for(const [r,color] of [[rings[0],palette[0]],[rings.at(-1),palette.at(-1)]])
      for(let i=1;i<n-1;i++) tri(r[0],r[i],r[i+1],color,glow);
  }
  function stone(cx,y,cz,rx,rz,h,palette,lean=0,n=6,glow=1) {
    if(outlook) return;
    const ring=(t,r)=>Array.from({length:n},(_,j)=>{
      const a=tau*j/n+.25*t;
      return [cx+rx*r*Math.cos(a)+t*lean, y+h*t, cz+rz*r*Math.sin(a)];
    });
    loft([ring(0,.86),ring(.7,1),ring(1,.14)],palette,glow);
  }
  // Profile is [relative width, height, colour of following strip, radiance].
  // Ends at a tile edge stay open for the adjacent tile. No internal cap walls.
  function ribbon(stations,profile,cap=false) {
    if(outlook) {
      // Retain the complete terminal profile. A decimated profile at
      // either end would open slits even where the centre lines meet.
      const step=Math.max(2,Math.floor((stations.length-1)/6));
      stations=stations.filter((_,i)=>i%step===0||i===stations.length-1);
    }
    let prev;
    for(const [k,{p:[cx,y,cz],w,bank=0,dx=1,dz=0,depth=1,roll=0}] of stations.entries()) {
      // Rotate the entire cross section, including its thickness. Projecting
      // only its width would collapse both faces at a quarter turn.
      const c=Math.cos(roll),s=Math.sin(roll);
      const ring=profile.map(([u,v])=>{
        const h=v*depth+bank*u, radial=c*w*u-s*h;
        return [cx+dx*radial,y+s*w*u+c*h,cz+dz*radial];
      });
      if(prev) for(let j=0;j<profile.length;j++) {
        const i=(j+1)%ring.length;
        quad(prev[j],ring[j],ring[i],prev[i],profile[j][2],profile[j][3]);
      }
      if(cap && ((cap===true && k===0) || k===stations.length-1))
        for(let j=1;j<ring.length-1;j++) tri(ring[0],ring[j],ring[j+1],
          cap===true?profile.at(-1)[2]:cap.color,cap.light);
      prev=ring;
    }
    stats.bridges++;
  }
  function finish(layout) {
    const p=new Float32Array(positions);
    const bits=new Uint32Array(p.buffer);
    let h=hash(seed,x,z,bits.length);
    for(let i=0;i<bits.length;i++) h=Math.imul(h^bits[i],16777619);
    return {layout,positions:p,colors:new Float32Array(colors),spans,hints,...stats,fingerprint:h>>>0};
  }
  return {tri,quad,loft,stone,ribbon,patch,hint,stats,finish};
}
