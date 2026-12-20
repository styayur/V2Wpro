import {Triangle,Vector3} from 'three';
import {packet,exportTiles} from './landscape.js';
import {size,themes} from '../stream/index.js';
import {geometryRules,readProject} from './project.js';

// 49 full-resolution tiles, below the consumer's 12 km extent budget.
// The water is visual only. The navigable bed is the existing solid mesh.
export function transect(input,progress=()=>{}){
  const p=readProject(input),silk=p.theme===themes[1];
  if(!silk&&p.theme!==themes[0])throw Error('A tidal valley is required');
  const tiles=[];
  let triangles=0;
  for(let k=0;k<49;k++){
    const tile=packet({generator:p.generator,seed:p.seed,theme:p.theme,x:silk?-k:0,z:silk?0:-k,far:false,rules:geometryRules(p.rules)});
    triangles+=tile.positions.length/9;
    if(triangles>850000)throw Error('Transect exceeds export budget');
    tiles.push(tile);progress(k+1,49);
  }
  // Start at a sampled vertex, including the consumer's float32 rounding.
  const u=size/2,v=size*7/8;
  const [x,z]=silk?[v,u]:[u,v];
  const a=tiles[0].positions;
  let y;
  for(let i=a.length-8*8*18;i<a.length;i+=3)if(a[i]===x&&a[i+2]===z){y=a[i+1]+8;break}
  if(!Number.isFinite(y))throw Error('Missing riverbed');
  // The importer probes the next 60 m every two metres. Check the full
  // sphere envelope, including reefs, before publishing a horizontal entry.
  const tri=new Triangle(),probe=new Vector3(),support=new Vector3();
  const clear=h=>{
    for(let i=0;i<a.length;i+=9){
      tri.a.fromArray(a,i);tri.b.fromArray(a,i+3);tri.c.fromArray(a,i+6);
      if(Math.min(tri.a.y,tri.b.y,tri.c.y)>h+7||Math.max(tri.a.y,tri.b.y,tri.c.y)<h-7)continue;
      for(let d=0;d<=60;d++){
        probe.set(x-(silk?d:0),h,z-(silk?0:d));
        if(tri.closestPointToPoint(probe,support).distanceToSquared(probe)<49)return false;
      }
    }
    return true;
  };
  for(let lift=0;lift<=18;lift++)if(clear(y+lift)){
    y+=lift;
    return exportTiles(tiles,p,{version:1,position:[x,y,z],toward:[x-(silk?60:0),y,z-(silk?0:60)]});
  }
  throw Error('No clear valley approach for this seed');
}
