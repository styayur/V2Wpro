import { deflateSync } from "node:zlib";

// Baked original material studies. The game needs only ordinary glTF textures.
const colors={
  stone:[203,184,147],shadow:[45,64,67],brass:[187,137,79],edge:[242,203,143],
  teal:[49,119,121],deep:[25,78,84],light:[255,196,114],paper:[202,218,186],
  leaf:[81,120,77],soil:[117,106,81],water:[75,151,149],paving:[182,166,130],
};
const mix=(a,b,t)=>a.map((n,i)=>Math.round(n+(b[i]-n)*t));
function facade(x,y,houses) {
  const cols=houses?16:32, levels=houses?8:12;
  const bay=Math.floor(x*cols),row=Math.floor(y*levels), u=(x*cols)%1,v=(y*levels)%1;
  // The lower fifth forms a stone arcade, the middle a curtain wall, the roof a bronze frieze.
  if(y>0.82) {
    const t=(y-0.82)/0.18;
    const arch=Math.sqrt(Math.max(0,1-((u-0.5)/0.37)**2));
    if(t>0.86) return t>0.93?colors.shadow:colors.brass;
    if(t>0.42-0.34*arch && Math.abs(u-0.5)<0.37) {
      if(Math.abs(u-0.5)>0.30 || Math.abs(t-(0.42-0.34*arch))<0.07) return colors.edge;
      return Math.abs(u-0.5)<0.055?colors.brass:colors.deep;
    }
    return u<0.10 ? colors.shadow : u<0.18?colors.edge:colors.stone;
  }
  if(y<0.09) {
    const chevron=Math.abs(u-0.5)*0.7;
    return Math.abs((y/0.09)-chevron-0.2)<0.10 ? colors.edge : y<0.02?colors.brass:colors.deep;
  }
  if(v<0.085) return colors.edge;
  if(v>0.85) return v>0.94 ? colors.brass:colors.shadow;
  if(u<0.13) return u<0.045?colors.edge:colors.brass;
  if(u>0.94 || Math.abs(u-0.56)<0.025) return colors.shadow;
  const illuminated=(bay*7+row*11+(houses?3:0))%13 < (houses?4:3);
  const tint=illuminated ? mix(colors.paper,colors.light,((bay+row)%4)/3) :
    mix(colors.teal,colors.deep,((bay*13+row*7)%11)/10);
  return mix(tint,v<0.18?colors.shadow:colors.paper,v<0.18?0.24:(1-v)*0.12);
}
function roof(x,y) {
  const dx=2*x-1,dy=2*y-1,rad=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
  if(rad>0.92) return colors.stone;
  if(rad>0.85 || Math.abs(rad-0.49)<0.035) return colors.brass;
  if(rad<0.32) return rad>0.27?colors.stone:mix(colors.water,colors.deep,0.25+0.12*Math.sin(28*x+13*y));
  if(rad<0.47) return colors.paving;
  const path=Math.abs(Math.sin(4*a));
  if(path<0.23) return path<0.17?colors.paving:colors.brass;
  const tuft=0.25+(1+Math.sin(53*x)*Math.sin(55*y))*0.17;
  return mix(colors.leaf,colors.soil,tuft);
}
function pier(x,y) {
  const u=Math.abs(x-0.5)*2;
  if(y>0.91 || y<0.08) return (y>0.94 && y<0.98)||(y<0.07&&y>0.04)?colors.brass:colors.stone;
  if(u>0.78) return u>0.88?colors.stone:colors.brass;
  const scallop=Math.abs(x-0.5)*0.55;
  if(Math.abs(y-0.18-scallop)<0.022 || Math.abs(y-0.82+scallop)<0.022) return colors.edge;
  return u<0.09?colors.brass:mix(colors.teal,colors.deep,0.6);
}

// PNG RGBA rows use filter type zero and a conventional CRC for each chunk.
const crcTable=Array.from({length:256},(_,n)=>{
  for(let j=0;j<8;j++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n>>>0;
});
function chunk(name,payload) {
  const out=Buffer.alloc(12+payload.length);
  out.writeUInt32BE(payload.length,0);out.write(name,4,"ascii");payload.copy(out,8);
  let crc=0xffffffff;
  for(const b of out.subarray(4,8+payload.length)) crc=(crc>>>8)^crcTable[(crc^b)&255];
  out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);
  return out;
}
export function districtTexture(kind) {
  const width=kind==="glass-bays"?1024:512,height=256;
  const image=Buffer.alloc(height*(width*4+1));
  const sample=kind==="glass-bays"?(x,y)=>facade(x,y,false):
    kind==="garden-bays"?(x,y)=>facade(x,y,true):kind==="roof-garden"?roof:pier;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const rgb=sample((x+0.5)/width,(y+0.5)/height), p=y*(width*4+1)+1+4*x;
    image[p]=rgb[0];image[p+1]=rgb[1];image[p+2]=rgb[2];image[p+3]=255;
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(image)),chunk("IEND",Buffer.alloc(0))]);
}
