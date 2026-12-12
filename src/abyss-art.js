import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { abyssTexture } from "./abyss-texture.js";

const {sin,cos,PI}=Math;
const turn=2*PI;

// glTF core PBR. A single embedded texture serves both reflected and emitted
// light on the glowing materials. Color factors are in linear light.
export function abyssMaterials(doc,writer) {
  doc.images=[];
  doc.textures=[];
  doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
  doc.materials=[];
  function finish(name,glow,roughnessFactor,color,blend=false) {
    const rgb=color ? new Color(color).toArray() : [1,1,1];
    const material={name,doubleSided:true,emissiveFactor:rgb.map(c=>c*glow),
      pbrMetallicRoughness:{baseColorFactor:[...rgb,1],metallicFactor:0,roughnessFactor}};
    if(!color) {
      const index=doc.images.length;
      doc.images.push({name,mimeType:"image/png",bufferView:writer.bufferViewBytes(abyssTexture(name))});
      doc.textures.push({sampler:0,source:index});
      material.pbrMetallicRoughness.baseColorTexture={index};
      material.emissiveTexture={index};
    }
    if(blend) material.alphaMode="BLEND";
    doc.materials.push(material);
  }
  finish("jade",.19,.86);
  finish("deep",.14,.79);
  finish("strata",.16,.88);
  finish("shelf",.24,.51);
  finish("bark",.12,.92);
  finish("moss",.23,.93);
  finish("gold",.95,.39,"#ffb42b");
  finish("coral",.77,.55,"#ff4b38");
  finish("leaf",.25,.72);
  finish("amethyst",.66,.18);
  finish("river",.33,.22,null,true);
  finish("cascade",.45,.28,null,true);
  finish("spray",.65,.91,null,true);
  return doc.materials.map(m=>m.name);
}

// A patch samples both position and texture space. Keep separate indices at
// folds (prism faces) and smooth normals along growing leaves and water.
function patch(cols,rows,sample) {
  const vertices=[],uv=[],indices=[];
  for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
    const u=i/cols,v=j/rows;
    const [x,y,z,s=u,t=v]=sample(u,v,j);
    vertices.push(x,y,z);
    uv.push(s,t);
    if(i<cols && j<rows) {
      const k=j*(cols+1)+i;
      indices.push(k,k+1,k+cols+1,k+cols+1,k+1,k+cols+2);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(vertices,3));
  geometry.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function garden(add,random,{position:[cx,cy,cz],radius:r}) {
  function blade(material,[x,y,z],angle,size,rise,folded) {
    add(material,patch(folded?2:1,3,(u,v)=>{
      const width=(.017+.19*Math.sin(PI*v))*(2*u-1);
      const lift=.42*Math.sin(PI*v)+rise*v+.33*Math.abs(width);
      return [x+size*(v*cos(angle)-width*sin(angle)),y+size*lift,
        z+size*(v*sin(angle)+width*cos(angle))];
    }));
  }
  // Rotated rosettes, with a whorl of coral bracts above each crown.
  for(let k=0;k<4;k++) {
    const angle=k*2.4+random(), offset=k===0?0:r*.48;
    const center=[cx+offset*cos(angle),cy-.04,cz+offset*sin(angle)];
    const size=r*(k===0?.93:.49);
    for(let i=0;i<10;i++) blade("leaf",center,angle+i*2.4,size*(.72+.41*random()),.08+i*.084,true);
    for(let i=0;i<6;i++) blade(i%3===0?"gold":"coral",center,angle+i*turn/6,
      size*(.27+.15*random()),1.9+random(),false);
  }
  // The runners creep from the crown to the rim, then separate into long
  // pendant trails. Each pair of small leaves faces a different direction.
  for(let k=0;k<6;k++) {
    const a=(k+.56*random())*turn/6, length=r*(.85+1.34*random());
    function runner(t) {
      const reach=r*(.35+.74*Math.min(1,4*t)+.07*sin(14*t+a));
      const y=cy+r*(.06+.25*Math.sin(PI*Math.min(1,t*4)))-Math.max(t-.25,0)*length;
      return [cx+reach*cos(a),y,cz+reach*sin(a)];
    }
    add("moss",patch(3,8,(u,t)=>{
      const [x,y,z]=runner(t),w=r*(.022-.015*t);
      return [x+w*cos(u*turn),y,z+w*sin(u*turn)];
    }));
    for(let i=0;i<8;i++) blade(i===7?"gold":"leaf",runner(.28+i*.1),a+(i%2?1:-1),
      (.26-i*.019)*r,-1,false);
  }
}

function outcrop(add,random,{position:[x,y,z],radius:r}) {
  // Six hard planar faces, slanting caps, and shorter outlying crystals.
  for(let k=0;k<8;k++) {
    const angle=turn*random(),spread=k===0?0:r*(.21+.53*random());
    const h=r*(k===0?2.24:.42+1.12*random()),w=h*(.12+.09*random());
    const tilt=k===0?.09:.21+.43*random();
    function edge(i,t) {
      const a=angle+i*turn/6,reach=spread+t*h*tilt;
      return [x+reach*cos(angle)+w*cos(a),y+h*(t-.06),z+reach*sin(angle)+w*sin(a)];
    }
    for(let i=0;i<6;i++) add("amethyst",patch(1,2,(u,v)=>{
      // Narrow asymmetric tips avoid coincident vertices and keep a lit edge.
      const a=edge(i+1-u,2*v*.81);
      if(v===1) {
        const p=edge(i+1-u,1);
        return [p[0]-.99*w*cos(angle+(i+1-u)*turn/6),p[1],
                p[2]-.99*w*sin(angle+(i+1-u)*turn/6),.5+.01*u,.99];
      }
      return [...a,u?.995:.005,.06+v*1.2];
    }));
  }
}

function water(add,random,river,falls) {
  if(river.length>1) add("river",patch(10,river.length-1,(u,v,j)=>{
    const {position:[x,y,z],width}=river[j],s=x+(u-.5)*width;
    return [s,y+.12*cos(.27*s+.16*z)+.1*sin(.3*z-.08*s),z,s/34,z/39];
  }));
  for(const {position:[x,y,z],width,bottom,yaw=0} of falls) {
    const height=y-bottom, lip=Math.min(5,width*.22);
    const at=(s,y,depth)=>[x+s*cos(yaw)+depth*sin(yaw),y,z-s*sin(yaw)+depth*cos(yaw)];
    // Offset ribbons arch over the lip, accelerate and fan out at impact.
    for(let k=0;k<4;k++) {
      const offset=k===0?0:width*((k-2)*.35+.06*random());
      const w=width*(k===0?1:.13+.23*random());
      const speed=lip*(k===0?.74:1+.21*k);
      add("cascade",patch(8,13,(u,t)=>{
        const s=offset+w*((.5-u)*(.94+.41*t*t)+.027*sin(9*t+k));
        const depth=speed*(1.2*t+.7*sin(1.63*t))+.26*sin(11*u+k+5*t);
        return [...at(s,y-height*t*t,depth),u,t*t*Math.max(1,height/39)+k*.23];
      }));
    }
    for(let j=0;j<14;j++) {
      const a=random()*turn, distance=lip*(1.6+1.76*random());
      const s=(random()-.5)*width*1.17, size=lip*(1+2.82*random());
      add("spray",patch(1,1,(u,v)=>{
        const across=size*(.5-u);
        return at(s+across*cos(a),bottom+size*(v-.37),distance+across*sin(a));
      }));
    }
  }
}

// The distant karst is an optional page in the same Gaussian layout used by
// Vertical Core. Every 3-sigma envelope sits beyond the client's camera clamp.
function horizon(random,skins) {
  const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  let maxX=0,maxZ=0;
  for(const {geometry} of skins) {
    if(!geometry.boundingBox) geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox;
    maxX=Math.max(maxX,-min.x,max.x);
    maxZ=Math.max(maxZ,-min.z,max.z);
  }
  const inner=Math.hypot(maxX+32,maxZ+32)+315;
  const records=[];
  function point(center,scale,rgb,alpha) {
    const bytes=Buffer.alloc(32);
    center.forEach((value,i)=>{
      bytes.writeFloatLE(value,i*4);
      bytes.writeFloatLE(scale[i],12+i*4);
      bounds.min[i]=Math.min(bounds.min[i],value-4*scale[i]);
      bounds.max[i]=Math.max(bounds.max[i],value+4*scale[i]);
    });
    bytes.set([...rgb,alpha,255,128,128,128],24);
    records.push(bytes);
  }
  for(let k=0;k<118;k++) {
    const a=turn*(k+.65*random())/118;
    const far=k%3===0, radius=inner+random()*100+(far?185:0);
    const height=145+random()*219+(far?178:0)+76*cos(a*5);
    const center=(s,y)=>[radius*cos(a)-s*sin(a),y,radius*sin(a)+s*cos(a)];
    // Ridge, shaded slope, and sunlit edge recede into violet haze.
    const width=23+random()*25, lean=(random()-.5)*107;
    const n=Math.ceil(height/29);
    for(let j=0;j<n;j++) {
      const t=(j+.5)/n, s=t*lean+8*sin(13*t+k), w=width*(1-.62*t);
      const y=t*height-29;
      point(center(s,y),[w,24,w],far?[114,115,162]:[50,107,126],242);
      point(center(s+w*.81,y+5),[w*.55,20,w*.55],far?[170,156,189]:[82,154,150],202);
    }
    point(center(lean,height-20),[width*.58,12,width*.58],far?[215,187,199]:[176,209,128],214);
    if(k%4===0) for(let i=0;i<9;i++)
      point(center(lean-35-i*3,height+94-i*7),[31-i*3,8,31-i*3],i?[84,98,136]:[206,185,96],235);
  }
  return {bytes:Buffer.concat(records),bounds};
}

/** Only the render batch is supplied here. No water, mist, crystal, vine or
 * distant mountain participates in static flight or obstacle queries. */
export function abyssDecor({seed,skins,plants,crystals,river,falls}) {
  let state=seed>>>0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const add=(material,geometry)=>skins.push({material,geometry});
  for(const plant of plants) garden(add,random,plant);
  for(const crystal of crystals) outcrop(add,random,crystal);
  water(add,random,river,falls);
  return horizon(random,skins);
}
