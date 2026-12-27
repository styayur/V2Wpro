import {crossingTile,crossingSpawn,crossingPath,tileSignature} from './flight.js';
import {mesh} from './mesh.js';
import {size,hash} from './field.js';

export const tidalVersion='v2w-tidal/1';
export const tidalSpawn=crossingSpawn;
export function tidalKey(theme,opening=0){
  if(!['estuary','snowmelt'].includes(theme)||![0,8,16,24].includes(opening))throw RangeError('tidal key');
  return 'v2w013-'+theme+(opening?'-o'+opening:'');
}
export function readTidalKey(key){
  const parts=typeof key==='string'&&key.length<26&&/^v2w013-(snowmelt|estuary)(?:-o(8|16|24))?$/.exec(key);
  return parts&&parts[0]===key?{theme:parts[1],opening:Number(parts[2]??0)}:null;
}
const colors=[0x254759,0x38737b,0x92cfbb,0xf0b49a,0xf46777];
function join(t,m,seed,x,z){
  const extra=m.finish(tidalVersion),offset=t.positions.length/3;
  for(const k of ['positions','colors']){
    const out=new Float32Array(t[k].length+extra[k].length);
    out.set(t[k]);out.set(extra[k],t[k].length);t[k]=out;
  }
  t.spans.push(...extra.spans.map(s=>({...s,first:s.first+offset,end:s.end+offset})));
  t.hints.push(...extra.hints);
  t.fingerprint=tileSignature(seed,x,z,t.positions);
  return t;
}

// Two tapered halves of a suspended arch. A separate cell owns each pair.
// Only the outer silhouette changes detail. The shared flight deck is unchanged.
export function tidalTile(theme,seed,x,z,far=false,opening=0){
  if(![0,8,16,24].includes(opening))throw RangeError('opening');
  const t=crossingTile(theme,seed,x,z,far);
  if(x!==0)return t;
  const m=mesh(theme,seed,x,z,far),path=crossingPath(theme,seed);
  const station=z*size+64, [u,h]=path(station);
  const phase=(hash(seed,x,z,37)>>>0)/4294967296;
  const rise=43+phase*26;
  // Long pauses between groups, with staggered fins leading the eye downstream.
  const cadence=((z%7)+7)%7;
  for(const side of [-1,1]){
    const ribs=far?1:cadence===3?1:cadence===5?2:3;
    const lean=side*9*Math.sin(.82*z);
    const summit=rise+lean+(cadence===3?24:0);
    for(let r=0;r<ribs;r++){
      const width=47+8*r+opening, depth=64+13*r+side*7;
      const crown=opening+12*r+(cadence===5?22:0);
      const ring=(a,b,d,y,t)=>[
        [a-b,y,d-t],[a+b,y,d-t*.5],[a+b*.74,y,d+t],[a-b*.6,y,d+t*.72]
      ];
      m.patch('tidal.'+z+'.'+side+'.'+r,()=>m.loft([
        ring(u+side*(width+8),7,depth-9,h-83,9),
        ring(u+side*width,6,depth,h-6,8),
        ring(u+side*(width-4),3.4,depth,h+summit*.46,6),
        ring(u+side*(width-15),4.4,depth-4,h+summit*.82,5),
        ring(u+side*(7+crown),2.6,depth-13,h+summit+3*r,4),
        ring(u+side*(3+crown),.45,depth-22,h+summit+4+3*r,1)
      ],colors));
    }
  }
  m.hint([u,h+3,64],'route');
  return join(t,m,seed,x,z);
}

// Moving gliding decks. Vertices and tick poses are shared by the viewer and the collider.
export function tidalFleet(theme,seed){
  const path=crossingPath(theme,seed);
  return [-24, -306, -584].map((z,index)=>{
    const [x,y]=path(z), side=index%2?1:-1;
    const m=mesh(theme,seed,0,0,false);
    m.patch('float.'+index,()=>m.ribbon([-47,-38,-17,22,38,48].map((v,j)=>({
      p:[0,0,v],w:[3,11,15,15,9,2][j]
    })),[[-1,0,0xec967b],[-.87,0,0x70c7b6],[.87,0,0xec967b],[1,0,0x386e78],
      [.73,-2,0x244555],[-.73,-2,0x386e78]],true));
    const {positions,colors}=m.finish('float');
    return {id:tidalVersion+'.'+theme+'.'+seed+'.'+index,positions,colors,
      pose(tick){
        if(!Number.isSafeInteger(tick)||tick<0)throw RangeError('tick');
        const t=tick/120+index*2;
        return {x:x+side*(78+9*Math.sin(t*.31)),y:y+8+4*Math.sin(t*.52),z:z+24*Math.cos(t*.25)};
      }};
  });
}

export function tidalRoute(theme,seed){
  const path=crossingPath(theme,seed);
  return Array.from({length:12},(_,i)=>{
    const z=64-i*size,[x,y]=path(z);
    return {id:'arch.'+(-i),position:{x,y:y+10,z},radius:18};
  });
}
