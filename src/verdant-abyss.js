import { Box3, BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, TubeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createGlbWriter } from "./glb-writer.js";
import { abyssDecor, abyssMaterials } from "./abyss-art.js";

const {sin,cos,PI}=Math;
const samples=(length,fn)=>Array.from({length},(_,i)=>fn(i));
const vec=p=>new Vector3(...p);
const ease=(s,start,end)=>(1-cos(PI*Math.max(0,Math.min(1,(s-start)/(end-start)))))/2;
const bounds=box=>({min:box.min.toArray(),max:box.max.toArray()});
// Trigonometric functions can differ in the last binary64 place on ARM.
// Canonicalise design coordinates before they enter a JSON or GLB field.
const metres=value=>Math.round(value*1e6)/1e6;
const position=p=>p.map(metres);

// Closed lofts. Each successive ring runs clockwise when seen from the starting cap.
// At the fork two half shelves share one edge until the channel actually opens.
function loft(rings,omit=()=>false) {
  const mesh=new BufferGeometry(), n=rings[0].length, end=n*(rings.length-1), faces=[];
  mesh.setAttribute("position",new Float32BufferAttribute(rings.flat(2),3));
  for(let i=0;i<end;i++) {
    if(omit(Math.floor(i/n),i%n)) continue;
    const j=i%n===n-1 ? i-n+1 : i+1;
    faces.push(i,j,i+n,j,j+n,i+n);
  }
  for(let k=1;k<n-1;k++) faces.push(0,k+1,k,end,end+k,end+k+1);
  return mesh.setIndex(faces);
}

// UVs follow the dominant plane of each facet. No texture data enters the physics file.
function skin(geometry) {
  const g=geometry.index?geometry.toNonIndexed():geometry.clone();
  g.computeVertexNormals();
  const {normal,position}=g.attributes, uv=[];
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));
    uv.push((nx>nz && nx>ny ? z:x)/18,(ny>nx && ny>nz ? z:y)/18);
  }
  return g.setAttribute("uv",new Float32BufferAttribute(uv,2));
}

function design(seed) {
  let state=seed;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const phase=random()*PI*2, bend=74+random()*13, spur=88+random()*14;
  const skins=[],colliders=[],routes=[],anchors=[],buildings=[],plants=[],crystals=[],falls=[];
  function solid(id,g,material,role="OBSTACLE",render=g) {
    colliders.push({id,role,geometry:g});
    skins.push({material,geometry:skin(render)});
  }
  function mark(id,kind,position,capabilities=["observe","guide"]) {
    anchors.push({id,kind,position:position.map(metres),capabilities});
  }
  function feature(id,kind,position) {
    buildings.push({id,kind,position:position.map(metres)});
    mark(id,"landmark",position);
  }
  // s increases into the gorge, +x is east. Both lines have a level approach
  // and an extended run-out after the last waypoint for unassisted release.
  function line(side,s) {
    const fork=ease(s,110,415);
    return side<0 ? [-bend*fork+(bend-28)*ease(s,445,780),
      142-130*ease(s,235,800),480-s] :
      [spur*fork-44*ease(s,480,755),142+30*ease(s,245,450)-82*ease(s,475,800),480-s];
  }
  const shelves=[];
  for(const side of [-1,1]) {
    const path=s=>line(side,s);
    const profile=s=>{
      const [x,y,z]=path(s), width=23+2.4*sin(s/37+side)+1.3*cos(s/13);
      const inner=s<=220?0:side*Math.max(2,Math.abs(x)-Math.abs(path(220)[0]));
      const edge=x+side*width;
      const l=side<0?edge:inner, r=side<0?inner:edge;
      return [[l,y,z],[r,y,z],[r,y-5,z],[l,y-5,z]];
    };
    shelves.push(loft(samples(231,i=>profile(i*5-70)),(i,k)=>i*5-70<220 && k===(side<0?1:3)));
    routes.push({id:side<0?"riftline":"waterfall-veil",surfaceId:"rift-shelf",
      points:samples(179,i=>{const [x,y,z]=path(i*5);return position([x,y+6,z]);})});
    for(const bank of [-1,1]) {
      const start=bank===side?0:235;
      const ledge=s=>{
        const [x,y,z]=path(s), ring=profile(s);
        const c=bank===side ? ring[side<0?0:1][0]-side*1.4 : x+bank*15;
        return [[c-0.27,y+0.08,z],[c+0.27,y+0.08,z],[c+0.27,y-0.1,z],[c-0.27,y-0.1,z]];
      };
      skins.push({geometry:skin(loft(samples(1+(890-start)/5,i=>ledge(start+i*5)))),material:side<0?"gold":"coral"});
    }
  }
  solid("rift-shelf",mergeGeometries(shelves),"shelf","SURFACE");
  mark("entrance","surface",[0,142,480],["glide","guide"]);
  mark("watershed","socket",[0,148,370],["scout","guide"]);
  for(const [i,route] of routes.entries()) {
    mark(route.id+"-line","route",route.points[72],["glide","guide"]);
    mark("egress-"+i,"escape",route.points.at(-1),["release"]);
  }
  feature("central-rift","gorge",[0,136,340]);
  feature("river-basin","estuary",[-22,1,-386]);
  const river=samples(118,i=>({position:[0,1,560-10*i],width:310}));
  const bed=loft(river.map(({position:[,y,z]})=>[[-238,y-12,z],[238,y-12,z],[238,-36,z],[-238,-36,z]]));
  solid("riverbed",bed,"deep");
  // Bedrock folds track both shelves. Each stratum shares its boundary
  // profile with the next. The open basin flares beyond the two arches.
  function wall(side,s) {
    const [x]=line(side,s);
    return x+side*(43+7*sin(s/77+phase)+4*sin(s/24)+82*ease(s,730,955));
  }
  for(const side of [-1,1]) {
    const ring=(s,j)=>{
      const cap=273+41*cos(s/57+phase+side)+23*sin(s/21+phase)+11*cos(s/9);
      const y=-23+(cap+23)*j/12, w=wall(side,s);
      return [w+side*(6*sin(s/37+2*j)+4*cos(s/19+j)+0.09*(y-120)),y,480-s];
    };
    for(let j=0;j<12;j++) {
      const sections=samples(121,i=>{
        const s=10*i-80, a=ring(s,j+1), b=ring(s,j);
        const outside=side*(263+18*cos(s/109+j));
        const peak=j===11 ? 24*cos(phase+s/34)+12*sin(s/13+side) : 0;
        const r=[a,b,[outside,b[1],b[2]],[outside,a[1]+peak,a[2]]];
        if(j===11) r.push([(a[0]+outside)/2+15*sin(s/23),a[1]+39+19*sin(s/21+phase)+8*cos(s/4),a[2]]);
        return side<0?r:r.reverse();
      });
      solid("fold-"+(side<0?"west-":"east-")+j,loft(sections),
        ["deep","deep","jade","deep","jade","jade","strata","jade","jade","deep","jade","moss"][j]);
    }
  }

  // Eroded columns, shelf buttresses and isolated hanging ledges.
  function column(id,x,z,foot,top,radius,material,shape=1,role="OBSTACLE") {
    const sides=7+Math.floor(random()*4), tilt=random()*0.32-0.16;
    const radii=samples(sides,()=>radius*(0.84+0.16*random()));
    const rings=[[0,1.11],[0.73,0.89],[0.95,1],[1,0.84]].map(([t,scale])=>
      samples(sides,i=>{
        const a=2*PI*i/sides+tilt, r=radii[i]*scale;
        return [x+r*cos(a)+tilt*radius*(t-1),foot+(top-foot)*t,z+r*shape*sin(a)];
      }));
    // Ascending rings use increasing azimuth for the upper cap's outward normal.
    solid(id,loft(rings.map(r=>r.reverse())),material,role);
  }
  for(let i=0;i<30;i++) {
    const side=i%2?1:-1, s=25+i*30+12*random(), [x,y,z]=line(side,s);
    const r=14+random()*7, top=y-0.3;
    column("bluff-"+i,x+side*32,z,-22,top,r,i%3?"jade":"deep",1.95);
    if(i%3===1) plants.push({position:[x+side*31,top,z],radius:6});
  }
  for(let i=0;i<19;i++) {
    const s=306+i*24, [x,,z]=line(1,s);
    const h=90+random()*172, r=5+random()*11;
    const cx=(x+line(-1,s)[0])/2+10*sin(i*1.37);
    column("basalt-"+i,cx,z,-20,h,r,"deep");
    if(i%3===0) crystals.push({position:[cx,h,z],radius:r/2});
    if(i===6) feature("basalt-spires","pinnacles",[cx,h,z]);
  }
  for(const side of [-1,1]) for(let i=0;i<7;i++) {
    const s=125+91*i+side*16, [x,y,z]=line(side,s);
    const h=y+26+54*sin(i*3.4+side), cx=x+side*38;
    column("garden-"+(side>0?"east-":"west-")+i,cx,z,h-19,h,17,"moss",1.3,"SURFACE");
    plants.push({position:[cx-side*5,h,z],radius:10});
    if(i===1 && side===1) feature("hanging-gardens","terraces",[cx,h,z]);
  }

  // Variable section stone and root vaults. The grotto has deep longitudinal facets.
  const feet=[];
  function arch(id,side,s,span,height,thickness,depth,finish,root=false) {
    const [x,y,z]=line(side,s), n=32, twist=random()*2*PI;
    const sections=samples(n+1,i=>{
      const t=i/n, a=t*PI, dx=-cos(a), dy=sin(a);
      const r=thickness*(1+0.15*sin(7*a+twist)+0.6*Math.abs(dx)**8);
      const cx=x+span*dx, cy=y-12+height*dy, cz=z+sin(a*4+twist)*(root?14:3);
      return samples(10,k=>{
        const b=k*PI/5, u=cos(b)*r;
        return [cx+dx*u,cy+dy*u,cz+depth*sin(b)*(1+0.12*sin(a*9))];
      });
    });
    solid(id,loft(sections),finish);
    for(const sign of [-1,1]) feet.push([x+span*sign,y,z,thickness,depth]);
    if(root) {
      for(const k of [-1,1]) {
        const knots=sections.filter((_,i)=>i%2===0).map((ring,i)=>{
          const p=vec(ring[k>0?2:8]);
          p.y+=1.5*sin(i*2);
          return p;
        });
        skins.push({material:"bark",geometry:new TubeGeometry(new CatmullRomCurve3(knots),48,1.6,7)});
      }
      plants.push({position:[x,y-12+height+thickness,z+sin(twist)*14],radius:6});
    }
    return [x,y+height-12,z];
  }
  feature("root-bridges","canopy",arch("root-span",1,103,56,56,5.8,6,"bark",true));
  arch("vine-crossing",-1,360,45,70,6,5,"bark",true);
  arch("jade-gate",-1,475,35,52,7,12,"jade");
  arch("sun-gate",1,405,35,56,7,9,"strata");
  arch("veil-root",1,669,38,61,4,5,"bark",true);
  feature("crystal-caverns","vault",arch("geode-shell",-1,635,36,54,11,48,"deep"));
  for(let i=0;i<10;i++) {
    const side=i%2?1:-1, s=585+11*i, [x,y,z]=line(-1,s);
    const p=[x+side*20,y,z];
    crystals.push({position:p,radius:5+random()*4});
  }
  for(const [i,[s,top,bottom,width]] of [[330,262,206,42],[347,206,1,54],[476,293,218,62],
    [490,218,1,77],[587,229,1,43]].entries()) {
    const [x,,z]=line(1,s), tx=x+(bottom>1?39:33);
    column("spring-"+i,tx+14,z,top-20,top,19,"moss",width/25);
    falls.push({position:[tx-6,top,z],width,bottom,yaw:-PI/2});
    if(i===3) feature("waterfall-veil","cataract",[tx-6,top,z]);
  }
  for(const [i,[x,y,z,r,d]] of feet.entries()) {
    column("abutment-"+i,x,z,-19,y+3,1.3*r+6,"jade",Math.max(1.25,d/r));
    plants.push({position:[x,y+3,z+Math.max(1.25*r,d)],radius:6});
  }
  for(const side of [-1,1]) {
    const [x,y,z]=line(side,1080);
    column("delta-"+(side<0?"west":"east"),x,z+23,-21,y-1,28,"jade",1.5);
  }
  for(let i=0;i<13;i++) {
    const side=i%2?1:-1, x=side*(78+44*random()), z=-357-i*19;
    const top=6+random()**2*74, radius=9+random()*16;
    column("islet-"+i,x,z,-18,top,radius,i%3?"deep":"jade");
    (i%3?plants:crystals).push({position:[x,top,z],radius:0.58*radius});
  }
  return {skins,colliders,routes,anchors,buildings,plants,crystals,falls,river};
}

function encode(parts,physical,anchors=[]) {
  const doc={asset:{version:"2.0",generator:"V2Wpro Verdant Abyss"},scene:0,scenes:[{nodes:[]}],
    nodes:[],meshes:[],materials:[],buffers:[],bufferViews:[],accessors:[]};
  const writer=createGlbWriter(doc), box=new Box3();
  const materials=physical?[]:abyssMaterials(doc,writer);
  function node(item) {doc.scenes[0].nodes.push(doc.nodes.push(item)-1);}
  const batches=physical?parts:[...new Set(parts.map(p=>p.material))].map(material=>{
    const pieces=parts.filter(p=>p.material===material).map(({geometry:g})=>{
      const mesh=g.index?g.toNonIndexed():g;
      for(const key of Object.keys(mesh.attributes)) if(!["position","normal","uv"].includes(key)) mesh.deleteAttribute(key);
      return mesh;
    });
    return {id:"abyss-"+material,material,geometry:mergeGeometries(pieces)};
  });
  for(const {id,geometry:g,material,role} of batches) {
    g.computeBoundingBox();
    box.union(g.boundingBox);
    const attributes={POSITION:writer.accessor(g.attributes.position.array,"VEC3",bounds(g.boundingBox))};
    const primitive={attributes};
    if(!physical) {
      attributes.NORMAL=writer.accessor(g.attributes.normal.array,"VEC3");
      attributes.TEXCOORD_0=writer.accessor(g.attributes.uv.array,"VEC2");
      primitive.material=materials.indexOf(material);
      if(primitive.material<0) throw Error("Unknown finish "+material);
    }
    if(g.index) primitive.indices=writer.accessor(g.index.array,"SCALAR");
    node({name:id,mesh:doc.meshes.push({primitives:[primitive]})-1,extras:physical?
      {skimmerRole:role,collisionOnly:true,surfaceId:id}:{skimmerRole:"DECORATION"}});
  }
  for(const {position,...semantic} of anchors)
    node({name:semantic.id,translation:position,extras:{motionSemantic:{version:1,...semantic}}});
  return {bytes:writer.finish(),bounds:bounds(box)};
}

export function verdantAbyss(seed) {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff) throw Error("Expected uint32 seed");
  const gorge=design(seed);
  const physical=encode(gorge.colliders,true,gorge.anchors);
  const distant=abyssDecor({seed,...gorge});
  distant.bounds={min:distant.bounds.min.map(Math.floor),max:distant.bounds.max.map(Math.ceil)};
  const visual=encode(gorge.skins,false);
  const data=value=>({bytes:Buffer.from(JSON.stringify(value)+"\n"),bounds:physical.bounds});
  return {spawn:{position:[0,152,480],toward:[0,152,430]},resources:[
    {id:"abyss-mesh",role:"mesh",...visual},
    {id:"abyss-collision",role:"collision",...physical},
    {id:"abyss-motion",role:"motion",...data({format:"v2w-static-routes",version:1,routes:gorge.routes})},
    {id:"abyss-semantics",role:"semantic",...data({format:"v2w-city-semantics",version:1,anchors:gorge.anchors})},
    {id:"abyss-structure",role:"structure",...data({format:"v2w-urban-structure",version:1,
      districts:[{id:"verdant-abyss",name:"Verdant Abyss · 翠渊",buildings:gorge.buildings}]})},
    {id:"mist-range",role:"splat",...distant},
  ]};
}
