// The exchange has a separate identity. No historical tile or project is upgraded.
import {isGeo,geography,basin,stage} from './geography.js';
import {mesh} from './mesh.js';
import {hash,size} from './field.js';

export const crossingRecipe='v2w-crossing/1';
export function tileSignature(seed,x,z,positions) {
  const words=new Uint32Array(positions.buffer,positions.byteOffset,positions.length);
  let h=hash(seed,x,z,words.length);
  for(const value of words)h=Math.imul(h^value,16777619);
  return h>>>0;
}

// Open-ended viaduct following a smoothed projection of the central river.
// The centre never leaves the owning column. Re-evaluate shared stations in
// absolute coordinates, including the final station of each negative tile.
// Envelope the sampled banks and mature canopy instead of trimming the
// vegetation. Two adjacent 110 m stations share most of the survey window.
function alignment(b){
  const peaks=new Map(),levels=new Map();
  function station(i){
    if(!levels.has(i)){
      let y=stage(i*110)+(b.town?78:60);
      for(let j=i*5-35;j<=i*5+35;j++){
        if(!peaks.has(j))peaks.set(j,Math.max(...[60,85,110,135,160].map(x=>b.sample(x,j*22).h)));
        y=Math.max(y,peaks.get(j)+46-.052*Math.abs(j*22-i*110));
      }
      levels.set(i,y);
    }
    return levels.get(i);
  }
  return z=>{
    const u=z/110,i=Math.floor(u),t=u-i;
    const y=station(i)*(1-t)+station(i+1)*t;
    return [110+.12*(b.bank(110,z)-110),y+4*Math.sin(z/270),z];
  };
}
export function crossingPath(theme,seed,rules={}){
  return alignment(basin(theme,seed,rules));
}
export function crossingSpawn(theme,seed,rules={}){
  const b=basin(theme,seed,rules),[x,y,z]=alignment(b)(180);
  return {position:{x,y:y+8,z},yaw:0,pitch:-.008,speed:66};
}
export function crossingTile(theme,seed,x,z,far=false,rules={}){
  if(!isGeo(theme)||typeof far!=='boolean')throw RangeError('Invalid crossing');
  const t=geography(theme,seed,x,z,rules,far);
  t.spans=t.spans.filter(s=>s.end>s.first).map(s=>({...s,id:s.id+'.cell.'+x+'.'+z}));
  if(x!==0)return t;
  const b=basin(theme,seed,rules),m=mesh(theme,seed,x,z,far);
  const viaduct=alignment(b);
  const stations=Array.from({length:23},(_,i)=>{
    const p=viaduct(z*size+i*10);
    p[2]=i*10;
    if(i===0||i===11)m.hint(p,i?'route':'socket');
    return {p,w:27+3*Math.cos((z*size+i*10)/88)};
  });
  m.patch('crossing.0',()=>m.ribbon(stations,[
    [-1,0,0xe6b764],[-.92,0,0x42687b],[.92,0,0xe6b764],[1,0,0x29445c],
    [.89,-3,0x203949],[-.89,-3,0x29445c]
  ]));
  m.patch('pier.'+z,()=>{
    for(const i of [5,16]){
      const [u,h,v]=stations[i].p;
      const rings=[[-40,5],[h-14,3],[h-3,14]].map(([y,r])=>[
        [u-r,y,v-2],[u+r,y,v-2],[u+r,y,v+2],[u-r,y,v+2]
      ]);
      m.loft(rings,[0x586577,0x97684f]);
    }
  });
  const extra=m.finish('crossing'),offset=t.positions.length/3;
  for(const field of ['positions','colors']){
    const a=t[field],both=new Float32Array(a.length+extra[field].length);
    both.set(a);both.set(extra[field],a.length);t[field]=both;
  }
  t.spans.push(...extra.spans.map(s=>({...s,first:s.first+offset,end:s.end+offset})));
  t.hints.push(...extra.hints);
  t.bridges+=extra.bridges;
  t.fingerprint=tileSignature(seed,x,z,t.positions);
  return t;
}
