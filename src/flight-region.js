import {atlasTile} from '../stream/memory.js';
import {isCosmos,cosmosSpawn,cosmosTile} from '../stream/cosmos.js';
import {geometryRules,readProject} from './project.js';
import {geography,geoEntry,isGeo,size} from '../stream/index.js';
import {exportTiles} from './landscape.js';

// Fixed ground coordinates make a diagnostic portable across saved camera
// poses and Worker completion orders. No distant or liquid surfaces.
export const regionFormat='v2w-flight-region/1';
export function flightRegion(input){
  const project=readProject(input);
  if(!isGeo(project.theme)&&!isCosmos(project.theme))throw new RangeError('UNSUPPORTED_REGION');
  const {theme,seed}=project,rules=geometryRules(project.rules);
  const tiles=[];
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
    const {positions,colors}=project.atlas?atlasTile(project.atlas,x,z):isCosmos(theme)?cosmosTile(theme,seed,x,z,false,rules):geography(theme,seed,x,z,rules,false);
    // Both consumers must receive the same non-degenerate triangles.
    // Classify after Float32 translation, as in the static collision adapter.
    const world=positions.map((n,i)=>n+(i%3===0?x*size:i%3===2?z*size:0));
    let end=0;
    for(let i=0;i<world.length;i+=9){
      const ax=world[i+3]-world[i],ay=world[i+4]-world[i+1],az=world[i+5]-world[i+2];
      const bx=world[i+6]-world[i],by=world[i+7]-world[i+1],bz=world[i+8]-world[i+2];
      const area=(ay*bz-az*by)**2+(az*bx-ax*bz)**2+(ax*by-ay*bx)**2;
      if(!Number.isFinite(area))throw RangeError('INVALID_GEOMETRY');
      if(!area)continue;
      if(end!==i){
        positions.copyWithin(end,i,i+9);
        colors.copyWithin(end,i,i+9);
      }
      end+=9;
    }
    if(!end)throw RangeError('EMPTY_TILE');
    tiles.push({x,z,far:false,positions:positions.subarray(0,end),colors:colors.subarray(0,end)});
  }
  const coast=isCosmos(theme)?cosmosSpawn(theme,seed,rules):null;
  const [x,y,z]=coast?[coast.position.x,coast.position.y,coast.position.z]:geoEntry(theme);
  const entry={version:1,position:[x,y,z],toward:[x,y,z-60]};
  const bytes=exportTiles(tiles,project,entry);
  const colliders=tiles.map(t=>({id:'tile.'+t.x+'.'+t.z,positions:t.positions,translation:[size*t.x,0,size*t.z]}));
  return {format:regionFormat,bytes,colliders,spawn:coast??{position:{x,y,z},yaw:0,pitch:0,speed:66}};
}
