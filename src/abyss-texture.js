import { crc32 } from "node:zlib";

// Each tile uses a hand-authored color ramp. Stored DEFLATE blocks keep
// the encoded bytes identical across zlib versions and CPU targets.
function chunk(kind, bytes) {
  const out=Buffer.alloc(12+bytes.length);
  out.writeUInt32BE(bytes.length);
  out.write(kind,4,"ascii");
  bytes.copy(out,8);
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
  return out;
}

const clamp=x=>Math.min(1,Math.max(0,x));
function tile(colors,sample,width=128,height=128) {
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height,4);
  header[8]=8;
  header[9]=3; // Indexed RGB, with an optional alpha value for each entry.
  const palette=Buffer.alloc(768), alpha=Buffer.alloc(256);
  const stops=colors.map(hex=>Buffer.from(hex.length===6 ? hex+"ff" : hex,"hex"));
  for(let i=0;i<256;i++) {
    const t=i/255*(stops.length-1), j=Math.min(Math.floor(t),stops.length-2);
    const channel=c=>Math.round(stops[j][c]+(stops[j+1][c]-stops[j][c])*(t-j));
    for(let c=0;c<3;c++) palette[3*i+c]=channel(c);
    alpha[i]=channel(3);
  }
  const rows=Buffer.alloc((width+1)*height);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++)
    rows[y*(width+1)+1+x]=Math.round(255*clamp(sample((x+.5)/width,(y+.5)/height)));
  const blocks=[Buffer.from([0x78,1])];
  for(let offset=0;offset<rows.length;offset+=65535) {
    const data=rows.subarray(offset,offset+65535), block=Buffer.alloc(5);
    block[0]=Number(offset+data.length===rows.length);
    block.writeUInt16LE(data.length,1);
    block.writeUInt16LE(65535-data.length,3);
    blocks.push(block,data);
  }
  let a=1,b=0;
  for(const x of rows) { a=(a+x)%65521; b=(b+a)%65521; }
  const checksum=Buffer.alloc(4);
  checksum.writeUInt32BE(65536*b+a);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",header),chunk("PLTE",palette),
    ...(alpha.some(x=>x!==255)?[chunk("tRNS",alpha)]:[]),
    chunk("IDAT",Buffer.concat([...blocks,checksum])),chunk("IEND",Buffer.alloc(0)),
  ]);
}

// Periodic lattice noise. Integer periods and wrapped indices make all four
// edges meet, including after the coordinate warps used for mineral veins.
const fract=n=>n-Math.floor(n);
const smooth=t=>t*t*(3-2*t);
function noise(x,y,w,h=w) {
  const u=fract(x)*w,v=fract(y)*h,i=Math.floor(u),j=Math.floor(v);
  function at(a,b) {
    let n=Math.imul(a%w,15485863)^Math.imul(b%h,32452843);
    n=Math.imul(n^(n>>>16),0x7feb352d);
    return ((n^(n>>>15))>>>0)/4294967296;
  }
  const mix=(a,b,t)=>a+t*(b-a);
  const s=smooth(u-i);
  return mix(mix(at(i,j),at(i+1,j),s),mix(at(i,j+1),at(i+1,j+1),s),smooth(v-j));
}
const ridge=t=>Math.abs(2*fract(t)-1);
const grit=(x,y)=>noise(x,y,117,123)-.5;
function seam(x,y) {
  const h=noise(x,y,4,3), line=noise(x,y,11,7);
  const phase=y*6+x+.96*h+.38*line+.08*noise(x,y,26,14);
  const lamina=fract(phase);
  const vein=smooth(clamp(1-Math.abs(lamina-.095)*17));
  return .14+.33*h+.3*line+.13*noise(x,y,9,43)+.09*grit(x,y)
    +.19*vein-.16*smooth(lamina)-.16*smooth(clamp(1-lamina*13));
}
function flutes(x,y) {
  const bend=x+.072*noise(x,y,5,3)+.01*noise(x,y,13,7);
  const bark=noise(bend,y,33,5);
  return .07+.66*noise(bend,y,10,3)+.32*bark+.09*grit(x,y)-(bark<.25?.11:0);
}
const recipes={
  jade:()=>tile(["103246","135963","188572","5fb978","d2d989"],seam,512,256),
  deep:()=>tile(["201e40","36325b","344b67","43667b","759496"],flutes,256,256),
  strata:()=>tile(["663743","a85d46","d99965","ecc483","fff0c7"],seam,512,256),
  shelf:()=>tile(["145361","238782","53b9a5","8cddad","d5edba"],(x,y)=>{
    const pool=.6*noise(x,y,5)+.28*noise(x,y,12,15)+.12*noise(x,y,25,27);
    return .11+.68*pool+.14*grit(x,y)+.17*ridge(6*pool)**9;
  },256,256),
  bark:()=>tile(["431e38","7d3643","ad5041","dd8553","ffbd78"],flutes,256,256),
  moss:()=>tile(["14595b","418b50","84bd41","ccea52","ffffaf"],(x,y)=>
    .46*noise(x,y,6)+.27*noise(x,y,19)+.27*noise(x,y,64)+.26*grit(x,y),256,256),
  leaf:()=>tile(["175854","399c4c","94d83c","e3f558","fffacc"],(x,y)=>{
    const d=Math.abs(2*x-1);
    return .18+.46*y+.09*d+(d<.055?.25:0)+.12*ridge(7*y-2*d);
  },64),
  amethyst:()=>tile(["242256","684ab7","bd75fc","f1c3f6","fff8ff"],(x,y)=>
    .1+.5*y+.19*ridge(2*y-.55*x)+.18*x+(x>.91?.2:0),64),
  river:()=>tile(["103a6faf","036d92c0","0aa7b9b2","47ddcfb9","d9fff1e6"],(x,y)=>{
    const tide=noise(x,y,5,7), ripples=noise(x+.1*tide,y+.1*tide,20,36);
    return .11+.43*tide+.27*ripples+.26*ridge(3*ripples+2*tide)**8;
  },128,256),
  cascade:()=>tile(["289ec415","52d9f075","85edeaa8","c9fffad3","fcfffff8"],(x,y)=>{
    const curl=x+.026*noise(x,y,3,3);
    return (.25+.39*noise(curl,y,17,4)+.46*noise(curl,y,54,6)+.07*grit(x,y))
      *smooth(clamp(7*Math.min(x,1-x)));
  },128,256),
  spray:()=>tile(["93dbe600","bcf2ff18","d1ffff64","eeffffcc"],(x,y)=>{
    const distance=2*Math.hypot(x-.5,y-.5);
    return clamp(1-distance**2)*(.43+.5*noise(x,y,7)+.17*noise(x,y,16));
  }),
};
const cache=new Map();
export function abyssTexture(name) {
  if(!cache.has(name)) cache.set(name,recipes[name]());
  return cache.get(name);
}
