import { Box3, BoxGeometry, Color, CylinderGeometry, Matrix4, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createGlbWriter } from "./glb-writer.js";
import { designSweep, sweepMesh } from "./parametric.js";

const palette = {
  limestone: ["#f2d8b2", 0.72, 0.03], jade: ["#31897c", 0.46, 0.27],
  glass: ["#266275", 0.24, 0.54], bronze: ["#c17c50", 0.39, 0.5],
  lantern: ["#ffd988", 0.48, 0.1], garden: ["#719458", 0.88, 0.01],
};
const spawn = {position:[0,54,215],toward:[0,54,165]};
const vector = a => new Vector3(...a);
const asBounds = box => ({min:box.min.toArray(), max:box.max.toArray()});
const shape = (geometry,x,y,z) => geometry.translate(x,y,z);
const box = (x,y,z,w,h,d) => shape(new BoxGeometry(w,h,d),x,y,z);
const drum = (x,y,z,top,bottom,height,n=24) =>
  shape(new CylinderGeometry(top,bottom,height,n),x,y,z);

// Parametric sweeps produce different render and collision tessellations of the same profile.
function sweep(id, center, section, rightAt) {
  return designSweep(id,t => {
    const tangent=vector(center(Math.min(1,t+1e-5))).sub(vector(center(Math.max(0,t-1e-5)))).normalize();
    const right=rightAt ? vector(rightAt(t)) : new Vector3(tangent.z,0,-tangent.x).normalize();
    const up=tangent.clone().cross(right).normalize();
    return {t,center:center(t),right:right.toArray(),up:up.toArray()};
  },section);
}

function district(seed) {
  const skins = [], colliders = [], routes = [], anchors = [], buildings = [];
  function solid(id,geometry,material,role="OBSTACLE",collision=geometry) {
    skins.push({geometry,material});
    colliders.push({id,role,geometry:collision});
  }
  function marker(id,kind,position,capabilities) {
    anchors.push({id,kind,position,capabilities});
  }
  function building(id,kind,position) { buildings.push({id,kind,position}); }
  function deck(id,center,width,material) {
    const half=width/2, level=2.8;
    const design=sweep(id,center,[[-half,0],[half,0],[half,-0.7],[half-1.5,-level],[-half+1.5,-level],[-half,-0.7]]);
    solid(id,sweepMesh(design),material,"SURFACE",sweepMesh(design,true));
    routes.push({id:id+"-flight",surfaceId:id,points:design.collisionStations.map(s=>
      s.center.map((v,i)=>v+6*s.up[i]))});
    for (const side of [-1,1]) {
      const edge=sweep(id+"-inlay",center,[[side*half*0.8-0.34,0.03],[side*half*0.8+0.34,0.03],
        [side*half*0.8+0.34,-0.15],[side*half*0.8-0.34,-0.15]]);
      skins.push({geometry:sweepMesh(edge),material:"lantern"});
    }
  }
  // The flight entrance faces the arcade and the tower. The first 145 m are straight and level.
  building("lantern-promenade","multi-level-arcade",[0,44,30]);
  deck("arrival-deck",t=>[0,44,255-420*t],36,"limestone");
  deck("east-gallery",t=>[68,88,100-250*t],22,"jade");
  for (let j=0;j<7;j++) {
    const z=90-j*37;
    for (const [level,height,offset,radius] of [[44,31,0,24],[88,22,68,16]]) {
      const id="arc-"+level+"-"+j;
      const center=t=>[offset-radius*Math.cos(Math.PI*t),level+height*Math.sin(Math.PI*t),z];
      const ring=sweep(id,center,[[-2.2,-1.4],[2.2,-1.4],[2.2,1.4],[-2.2,1.4]],()=>[0,0,1]);
      solid(id,sweepMesh(ring),"limestone","OBSTACLE",sweepMesh(ring,true));
      for(const side of [-1,1]) {
        const x=offset+side*radius;
        solid(id+"-pier-"+(side<0?"w":"e"),box(x,level/2,z,5,level,6),"jade");
        skins.push({geometry:box(x,level-1,z,5.8,2,7),material:"bronze"});
      }
    }
  }
  building("copper-ribbon","curved-bridge",[37,66,-170]);
  deck("copper-ribbon",t=>{
    const blend=t*t*(3-2*t);
    return [68*blend,44+44*blend,-165-102*Math.sin(Math.PI*t)+15*blend];
  },22,"bronze");
  // A broad turn at the northern landing and a side approach offer two independent exits.
  deck("north-belvedere",t=>[68+93*t,88,-150],23,"limestone");
  const towerX=-90, towerZ=-85;
  building("aurora-spire","spiral-tower",[towerX,0,towerZ]);
  const tiers = [[0,65,39,34],[65,134,34,29],[134,190,29,23],[190,244,23,14]];
  for (const [i,[floor,roof,base,cap]] of tiers.entries()) {
    solid("spire-tier-"+i,drum(towerX,(floor+roof)/2,towerZ,cap,base,roof-floor),"glass");
    for(let y=floor+4;y<roof;y+=7) {
      const r=base+(cap-base)*(y-floor)/(roof-floor);
      skins.push({geometry:drum(towerX,y,towerZ,r+0.45,r+0.65,0.95),material:"bronze"});
    }
    solid("spire-cornice-"+i,drum(towerX,roof,towerZ,cap+2,cap+3,2.4),"limestone");
  }
  solid("spire-lantern",drum(towerX,252,towerZ,7,11,16),"lantern");
  solid("spire-crown",drum(towerX,269,towerZ,0.35,7.5,19),"bronze");
  deck("spire-helix",t=>{
    const angle=-Math.PI/2+t*2.5*Math.PI, radius=54-13*t;
    return [towerX+radius*Math.cos(angle),47+t*149,towerZ+radius*Math.sin(angle)];
  },14,"jade");
  // Tiered annexes step down from the landmark toward the river. Seed affects only their envelopes.
  for (const [i,[x,z]] of [[125,37],[148,-65],[-148,60],[-150,-188],[140,-190]].entries()) {
    const h=54+((Math.imul(seed+i+1,2654435761)>>>8)%66), r=17+i%3*3;
    building("lantern-house-"+i,"terraced-garden",[x,0,z]);
    solid("house-"+i+"-base",drum(x,h/2,z,r-2,r,h,8),"jade");
    solid("house-"+i+"-roof",drum(x,h+6,z,r-7,r-6,12,8),"glass");
    for(let y=8;y<h;y+=11) skins.push({geometry:drum(x,y,z,r,r+0.1,1.4,8),material:"limestone"});
    solid("house-"+i+"-garden",drum(x,h+13,z,r-6,r-6,2,8),"garden");
  }
  marker("vertical-core-survey","district",[0,68,157],["scout"]);
  marker("entry-glide","surface",[0,44,177],["glide","observe"]);
  marker("promenade-landing","landmark",[0,44,85],["guide","observe"]);
  marker("gallery-fork","socket",[0,56,124],["guide","scout"]);
  marker("promenade-egress","escape",[12,59,127],["release"]);
  marker("spire-observation","landmark",[towerX,278.5,towerZ],["guide","observe"]);
  return {skins,colliders,routes,anchors,buildings};
}

function glb(meshes,collision,anchors=[]) {
  const slot=Object.keys(palette);
  const materials=slot.map(name=>{
    const [tone,roughnessFactor,metallicFactor]=palette[name], rgb=new Color(tone);
    return {name,pbrMetallicRoughness:{baseColorFactor:[...rgb.toArray(),1],roughnessFactor,metallicFactor},
      ...(name==="lantern" ? {emissiveFactor:rgb.multiplyScalar(0.72).toArray()}: {})};
  });
  const doc={asset:{version:"2.0",generator:"V2Wpro Vertical Core"},scene:0,scenes:[{nodes:[]}],
    nodes:[],meshes:[],materials:collision ? [] : materials,buffers:[],bufferViews:[],accessors:[]};
  const writer=createGlbWriter(doc), box=new Box3();
  for (const {id,geometry,material,role} of meshes) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox);
    const primitive={attributes:{POSITION:writer.accessor(geometry.attributes.position.array,"VEC3",asBounds(geometry.boundingBox))}};
    if (!collision) {
      primitive.attributes.NORMAL=writer.accessor(geometry.attributes.normal.array,"VEC3");
      primitive.material=slot.indexOf(material);
    }
    if (geometry.index) primitive.indices=writer.accessor(geometry.index.array,"SCALAR");
    const node={name:id,mesh:doc.meshes.push({primitives:[primitive]})-1,
      extras:collision ? {skimmerRole:role,collisionOnly:true,surfaceId:id} : {skimmerRole:"DECORATION"}};
    doc.scenes[0].nodes.push(doc.nodes.push(node)-1);
  }
  for(const {position,...semantic} of anchors) {
    doc.scenes[0].nodes.push(doc.nodes.length);
    doc.nodes.push({name:semantic.id,translation:position,extras:{motionSemantic:{version:1,...semantic}}});
  }
  return {bytes:writer.finish(),bounds:asBounds(box)};
}

// Batch skins by finish. The separate collision GLB preserves the stable face-owner nodes.
function batch(skins) {
  return Object.keys(palette).map(material=>{
    const pieces=skins.filter(s=>s.material===material).map(({geometry})=>{
      const triangles=geometry.index ? geometry.toNonIndexed() : geometry.clone();
      triangles.deleteAttribute("uv");
      return triangles;
    });
    return {id:"facades-"+material,geometry:mergeGeometries(pieces),material};
  });
}

function skyline(seed) {
  const records=[], bounds=new Box3();
  function add(position,scales,color) {
    const bytes=Buffer.alloc(32);
    position.forEach((v,i)=>bytes.writeFloatLE(v,i*4));
    scales.forEach((v,i)=>bytes.writeFloatLE(v,12+i*4));
    bytes.set([...color,238,255,128,128,128],24);
    records.push(bytes);
    const p=vector(position), extent=vector(scales).multiplyScalar(4);
    bounds.expandByPoint(p.clone().sub(extent)); bounds.expandByPoint(p.add(extent));
  }
  for(let i=0;i<110;i++) {
    const angle=2*Math.PI*i/110, band=(i*7+seed)%13;
    const radius=610+band*12, x=radius*Math.cos(angle), z=radius*Math.sin(angle);
    const h=48+((Math.imul(seed+i+1,2246822519)>>>9)%190), w=7+band/2;
    const levels=Math.ceil(h/11);
    for(let j=0;j<levels;j++) {
      const y=(j+0.5)*h/levels, size=w*(1-0.32*j/levels);
      for(const side of [-1,0,1]) {
        add([x-side*size*Math.sin(angle),y,z+side*size*Math.cos(angle)],
          [size*0.7,6.6,size*0.7],j%5===0?[183,147,119]:[95+band,133+band,140+band]);
      }
    }
    add([x,h+4,z],[w*0.6,4,w*0.6],[213,181,136]);
  }
  return {bytes:Buffer.concat(records),bounds:asBounds(bounds)};
}

export function verticalCore(seed) {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff) throw Error("Expected uint32 seed");
  const city=district(seed);
  const visual=glb(batch(city.skins),false), physical=glb(city.colliders,true,city.anchors);
  const data=(value)=>({bytes:Buffer.from(JSON.stringify(value)+"\n"),bounds:physical.bounds});
  return {spawn:structuredClone(spawn),resources:[
    {id:"city-mesh",role:"mesh",...visual},
    {id:"city-collision",role:"collision",...physical},
    {id:"city-motion",role:"motion",...data({format:"v2w-static-routes",version:1,routes:city.routes})},
    {id:"city-semantics",role:"semantic",...data({format:"v2w-city-semantics",version:1,anchors:city.anchors})},
    {id:"city-structure",role:"structure",...data({format:"v2w-urban-structure",version:1,
      districts:[{id:"vertical-core",name:"Vertical Core · 垂直核心",buildings:city.buildings}]})},
    {id:"skyline",role:"splat",...skyline(seed)},
  ]};
}
