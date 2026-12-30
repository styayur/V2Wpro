import {atlasTile} from '../stream/memory.js';
import {geometryRules} from './project.js';
import {isCosmos,cosmosTile,cosmosSpawn} from '../stream/cosmos.js';
import {generateTile,generateOutlook,tideway,size,themes,streamSpawn,geoEntry,geography,isGeo} from '../stream/index.js';
import {createGlbWriter} from './glb-writer.js';

// The stream consumer owns this 8x8 triangulation. Like Skimmer, use the
// (0,1)–(1,0) diagonal and preserve every sample on distant boundaries.
export function packet({theme,seed,rules,x,z,far,generator,atlas}) {
  if(atlas)return atlasTile(atlas,x,z,far);
  if(isCosmos(theme))return cosmosTile(theme,seed,x,z,far,rules);
  if(isGeo(theme))return geography(theme,seed,x,z,rules,far);
  const replay=generator==='v2w-stream/1@0.8.0'?'0.8.0':undefined;
  const tile=far?generateOutlook(theme,seed,x,z,rules):generateTile(theme,seed,x,z,rules,replay);
  if(theme!==themes[2]) {
    const {height,level}=tideway(theme,seed,rules),grid=[];
    for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
      const u=i*size/8,v=j*size/8;
      grid.push([u,height(x*size+u,z*size+v),v]);
    }
    const start=tile.positions.length;
    const positions=new Float32Array(start+8*8*18),colors=new Float32Array(positions.length);
    positions.set(tile.positions);colors.set(tile.colors);
    let index=start;
    for(let j=0;j<8;j++)for(let i=0;i<8;i++){
      const a=i+j*9;
      for(const k of [a,a+9,a+1,a+9,a+10,a+1]){
        const p=grid[k],h=Math.max(0,Math.min(1,(p[1]-level)/225));
        positions.set(p,index);
        colors.set(theme===themes[0]?[.016+.34*h,.07+.49*h,.14+.21*h]:[.045+.55*h,.03+.21*h,.12+.05*h],index);
        index+=3;
      }
    }
    tile.spans.push({first:start/3,end:index/3,id:theme+'.'+seed+'.basin'});
    Object.assign(tile,{positions,colors});
  }
  return {...tile,x,z,far};
}

const xyz=([x,y,z])=>({x,y,z});
export function exportTiles(tiles,project,flightEntry) {
  const gltf={asset:{version:'2.0',generator:project.generator},extras:{theme:project.theme,seed:project.seed,rules:project.rules},
    scenes:[{nodes:[]}],scene:0,nodes:[],meshes:[],accessors:[],buffers:[],bufferViews:[],
    materials:[{doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.9}}]};
  if(project.atlas)gltf.extras.styles=project.atlas.styles;
  const extras=gltf.scenes[0].extras={...gltf.extras};
  if(flightEntry)extras.flightEntry=flightEntry;
  else if(tiles.some(t=>!t.far&&t.x===0&&t.z===0)){
    const {theme,seed}=project;
    const {x,y,z}=isCosmos(theme)?cosmosSpawn(theme,seed,geometryRules(project.rules)).position:isGeo(theme)?xyz(geoEntry(theme)):streamSpawn(theme,seed).position;
    extras.flightEntry={version:1,position:[x,y,z],toward:[x,y,z-60]};
  }
  const writer=createGlbWriter(gltf);
  for(const {x,z,positions,colors} of tiles.filter(t=>!t.far).sort((a,b)=>a.x-b.x||a.z-b.z)){
    const min=[Infinity,Infinity,Infinity],max=min.map(()=>-Infinity);
    for(let i=0;i<positions.length;i++){
      const j=i%3; min[j]=Math.min(min[j],positions[i]);max[j]=Math.max(max[j],positions[i]);
    }
    const attributes={POSITION:writer.accessor(positions,'VEC3',{min,max}),
      COLOR_0:writer.accessor(colors.map(v=>Math.min(v,1)),'VEC3')};
    gltf.scenes[0].nodes.push(gltf.nodes.length);
    gltf.nodes.push({name:'tile '+x+' '+z,extras:{skimmerRole:'SURFACE',surfaceId:'tile.'+x+'.'+z},translation:[x*size,0,z*size],mesh:gltf.meshes.length});
    gltf.meshes.push({primitives:[{attributes,material:0}]});
  }
  if(!gltf.nodes.length)throw Error('No physical tiles');
  return writer.finish();
}
