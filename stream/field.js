// Lattice coordinates stay integral. Fold both words so flights beyond 2^32
// cells cannot return to the same neighbourhood by truncation.
export const size = 220;
export const tau = Math.PI * 2;
export const mix = (a,b,t) => a + (b-a)*t;
export const ease = t => t*t*(3-2*t);
export function hash(seed,...words) {
  let h = seed ^ 0x6d2b79f5;
  for (const word of words) {
    h = Math.imul(h ^ Math.floor(word / 4294967296), 0x85ebca6b);
    h = Math.imul(h ^ word, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  h = Math.imul(h ^ h >>> 15, 0x7feb352d);
  return (h ^ h >>> 16) >>> 0;
}

export function field(seed) {
  const unit = (...key) => hash(seed,...key)/4294967296;
  const noise = (x,z,scale,tag) => {
    const a = Math.floor(x/scale), b = Math.floor(z/scale);
    const u = ease(x/scale-a), v = ease(z/scale-b);
    return mix(mix(unit(a,b,tag),unit(a+1,b,tag),u),
      mix(unit(a,b+1,tag),unit(a+1,b+1,tag),u),v);
  };
  const ridge = (x,z) => .55*noise(x,z,5,71) + .3*noise(x,z,2,72) + .15*noise(x,z,1,73);
  // One broad transfer basin per macro-region. Adjacent owners evaluate
  // exactly the same catchment, including across negative coordinates.
  const basin=(x,z)=>{
    const a=Math.floor((x+4)/9), b=Math.floor((z+4)/9);
    const origin=a===0 && b===0;
    const px=9*a+(origin?0:Math.floor(unit(a,b,91)*5)-2);
    const pz=9*b+(origin?0:Math.floor(unit(a,b,92)*5)-2);
    return {dx:x-px,dz:z-pz,level:92+24*ridge(px,pz),port:Math.abs(x-px)<=1 && z===pz};
  };
  return {unit,noise,ridge,basin};
}

// Sample the same analytic station for both owners of a boundary. Compute
// horizontal offsets in tile space, even at intercontinental distances.
export function spine(f,x,z,t,silk) {
  const lane = k => {
    const b=f.basin(x,k);
    if(Math.abs(b.dx)<=1 && (b.dz===0 || b.dz===1))
      return [(f.unit(x,k,150)-.5)*10,b.level-(b.dx===0 ? 0 : (silk?82:54))];
    const u = f.unit(x,k,150);
    const offset = (u-.5)*(silk ? 52 : 29);
    const y = 94 + (f.ridge(x,k)-.5)*(silk ? 170 : 130);
    return [offset,y];
  };
  const a = lane(z), b = lane(z+1);
  const u = ease(t), bend = f.basin(x,z).port ? 0 : Math.sin(t*Math.PI)**2;
  return [110+mix(a[0],b[0],u)+bend*(f.unit(x,z,621)-.5)*(silk ? 42 : 20),
    mix(a[1],b[1],u)+bend*(f.unit(x,z,23)-.5)*(silk ? 23 : 8), t*size];
}
