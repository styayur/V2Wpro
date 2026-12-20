export * from './geography.js';
import {size, field, spine, ease, mix, tau} from './field.js';
import {mesh, tint} from './mesh.js';
import {subterra} from './subterra.js';
import {silk} from './silk.js';
import {archipelago} from './islands.js';

import {tidalArch} from './tideway.js';
export {tideway} from './tideway.js';
export {size};
import {parameters} from './genesis.js';
export {controls, limits, parameters} from './genesis.js';
import {strata} from './karst.js';
export function karstHeights(seed,rules) {
  validate(themes[2],seed);
  const f=field(seed), settings=parameters(themes[2],rules);
  return (x,z)=>strata(f,x/size,z/size,settings);
}
export const themes = Object.freeze(['celestial-archipelago','silk-expanse','luminous-subterra']);
export const recipe = 'v2w-stream/1';
export const isStreamTheme = value => themes.includes(value);
const validate = (theme,seed) => {
  if(!isStreamTheme(theme) || seed !== (seed>>>0)) throw new RangeError('Expected a stream theme and uint32 seed');
};
export function streamSpawn(theme,seed) {
  validate(theme,seed);
  const [x,y,z]=spine(field(seed),0,0,.875,theme===themes[1]);
  return {position:{x,y:y+8,z},yaw:0,pitch:-.012,speed:66};
}

// The socket belongs to the global edge, never to whichever neighbour loads first.
// A high ridge carries a causeway. The adjacent basin is open for flight.
function crossing(f,x,z,links) {
  return f.ridge(x,z+.5) + .32*f.unit(x,z,811) > 1.32-1.36*links;
}

export function generateTile(theme,seed,x,z,rules,replay) {
  if(replay!==undefined&&replay!=='0.8.0')throw new RangeError('Unknown replay version');
  return build(theme,seed,x,z,false,rules,replay);
}

// Render proxy only. Keep the exact edge sockets, well contours and island
// footprints. The client swaps the whole cell once collision is resident.
export function generateOutlook(theme,seed,x,z,rules) {
  return build(theme,seed,x,z,true,rules);
}

function build(theme,seed,x,z,outlook,rules,replay) {
  validate(theme,seed);
  if(![x,z].every(k=>Number.isSafeInteger(k) && Math.abs(k)<2**40))
    throw new RangeError('Tile exceeds sub-metre precision');
  const f=field(seed), m=mesh(theme,seed,x,z,outlook);
  const cloth=theme===themes[1], cave=theme===themes[2];
  const r=tag=>f.unit(x,z,tag), region=f.noise(x+.5,z+.5,3,39);
  const station=t=>spine(f,x,z,t,cloth);
  const basin=f.basin(x,z);
  const settings=parameters(theme,rules);
  const context={x,z,f,m,r,region,station,basin,outlook,settings,replay};
  if(!cave) tidalArch(context, cloth);
  if(cloth) return silk(context);
  const edge=cave ? 0x64fff4 : 0xffca66;
  const path=cave ? tint(0x384573,0x44688a,region) : tint(0xffe3b7,0xd3b486,region);
  const flank=cave ? 0x282441 : 0x715864;
  const profile=cave ? [
    [-1,0,edge,1.8],[-.94,0,0x235069],[-.87,0,path],[.87,0,0x235069],
    [.94,0,edge,1.8],[1,0,flank],[.84,-2,0x447479],[.54,-4.6,flank],
    [-.54,-4.6,0x447479],[-.84,-2,flank]
  ] : [[-1,0,edge,1.7],[-.93,0,flank],[-.87,0,path],[.87,0,flank],
    [.93,0,edge,1.7],[1,0,flank],[.88,-2.2,edge],[.86,-2.7,flank],[.54,-4.6,flank],
    [-.54,-4.6,flank],[-.86,-2.7,edge],[-.88,-2.2,flank]];
  const width=(cave ? 17 : 13)*settings.width;
  const rows=Array.from({length:33},(_,i)=>{
    const t=i/32, p=station(t);
    if(i%8===0 && i!==32) m.hint(p,i ? 'route' : 'socket');
    return {p,depth:cave && !basin.port ? 1+4*Math.sin(t*Math.PI)**2 : 1,w:width+(cave ? 7+3*Math.sin(t*tau*2) : 10)*Math.sin(t*Math.PI)**2};
  });
  m.patch('ridge.'+x,()=>m.ribbon(rows,profile));
  const center=station(.5);
  if(!cave) {
    // Branches approach the island from either side. The flat mesa is the
    // transfer area. Keep the through path above the bridge foundations.
    for(const side of [-1,1]) {
      const key=side===1? x+1:x;
      // The two banks share the same choice at a cut through the ridge.
      if(!crossing(f,key,z,settings.links) || [key-1,key].some(k=>f.basin(k,z).port)) continue;
      const end=[side===1?size:0,(spine(f,key-1,z,.5,false)[1]+spine(f,key,z,.5,false)[1])/2-1,
        110+(f.unit(key,z,431)-.5)*58];
      // Some paired arms end short of the joint. A flared lip frames a
      // real jump, with a continuous north/south route left on either side.
      const jump=f.unit(key,z,604)>.62;
      const arm=Array.from({length:jump?14:17},(_,i)=>{
        const t=i/16, u=ease(t);
        const p=[mix(center[0],end[0],t),mix(center[1]-1,end[1],u),mix(110,end[2],u)];
        if(i===12) m.hint(p);
        if(jump) p[1]+=6*u*u;
        return {p,w:11+3*(1-u)+(jump?6*u:0),dx:0,dz:1};
      });
      m.patch('col.'+key+'.'+z+(jump?'.'+side:''),()=>m.ribbon(arm,profile,jump && {color:edge,light:2.3}));
    }
    return archipelago(context,center);
  }
  return subterra(context,center);
}
export {watershed,network} from './drainage.js';
export {crossingRecipe,crossingTile,crossingSpawn,tileSignature} from './flight.js';
