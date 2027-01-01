import {createHash} from 'node:crypto';
import {generateTile,themes,streamSpawn} from '../stream/index.js';
// This frozen exchange is produced by the application, not a Tidal tile.
import pkg from '../package.json' with {type:'json'};

export const movement='v2w-rigid-region/1-experimental';
const xyz=(x,y,z)=>({x,y,z});
export function movingRegion(seed=24757,velocity=8){
  if(seed!==(seed>>>0)||!Number.isFinite(velocity)||Math.abs(velocity)>12)throw RangeError('translation');
  const theme=themes[0],tile=generateTile(theme,seed,0,0);
  const id=theme+'.'+seed+'.0.0',positions=tile.positions;
  const low=[Infinity,Infinity,Infinity],high=low.map(()=>-Infinity);
  for(let i=0;i<positions.length;i++){
    const axis=i%3;
    low[axis]=Math.min(low[axis],positions[i]);high[axis]=Math.max(high[axis],positions[i]);
  }
  const origin=xyz(0,0,0),linear=xyz(velocity,0,0);
  const box={min:[low[0]+Math.min(0,velocity*2),low[1],low[2]],
    max:[high[0]+Math.max(0,velocity*2),high[1],high[2]]};
  const region={format:movement,producer:'v2w-stream/1@'+pkg.version,theme,seed,cell:[0,0],
    units:'metre',frame:'tile-local-Y-up',clock:{hz:120,first:0,end:240},motion:'rigid-translation',
    surface:{id,revision:1,origin,linear,rotation:[0,0,0,1],sweptBounds:box},
    collision:{version:'triangle-f32le/1',sha256:createHash('sha256').update(positions).digest('hex'),triangles:positions.length/9},
    spawn:{position:streamSpawn(theme,seed).position,velocity:xyz(velocity,0,-66)},
    consumer:{version:'jielliuq/0.7.0-alpha.1',preflight:true,capture:0,release:144,replayThrough:192,unavailable:'reject'}};
  return {region,positions};
}
function equal(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
// Rebuild the geometry. A consumer never executes a supplied transform or
// accepts a sidecar for a different mesh, collision revision or time span.
export function consumeRegion(input,tick=0){
  if(!Number.isInteger(tick)||tick<0||tick>=240||input?.format!==movement)throw RangeError('region / tick');
  const data=movingRegion(input.seed,input.surface?.linear?.x);
  // Preserve the original digest-bound translation specimen.
  if(['v2w-stream/1@0.9.0','v2w-stream/1@0.9.1','v2w-stream/1@0.10.0-beta.1','v2w-stream/1@0.10.0-rc.1','v2w-stream/1@0.10.0','v2w-stream/1@0.13.0','v2w-stream/1@0.14.0'].includes(input.producer))data.region.producer=input.producer;
  if(!equal(data.region,input))throw RangeError('region binding');
  const {linear,origin}=input.surface;
  return {...data,offset:xyz(origin.x+linear.x*tick/input.clock.hz,0,0)};
}
