import {pointMap} from './perception.js';
import {scene} from './scene.js';
import {migrate,validateSemantic} from './semantic.js';

// Segment local camera-space patches. A patch is an editable proxy and
// supplies no evidence of a building, support, or a traversable interior.
export function depthScene(packet,info,seed=8131){
  if(packet?.origin!=='inferred'||!Array.isArray(packet.depth)||packet.depth.length>1048576)
    throw Error('Depth packet');
  const {points,depth,normals,width:w,height:h,confidence,backend}=pointMap(packet);
  const n=w*h, seen=new Uint8Array(n),queue=new Int32Array(n);
  const patches=[];
  const large=Math.max(12,Math.ceil(.005*n));
  let valid=0;
  for(let i=0;i<n;i++)if(depth[i])valid++;
  // A local discontinuity test alone can leak across a long curved bank.
  // Compare each point to the seed tangent plane as the frontier advances.
  for(let i=0;i<n;i++){
    if(seen[i]||!depth[i])continue;
    const nx=normals[3*i],ny=normals[3*i+1],nz=normals[3*i+2];
    if(!nx&&!ny&&!nz)continue;
    let end=1,weight=0;
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    queue[0]=i;seen[i]=1;
    for(let j=0;j<end;j++){
      const u=queue[j],offset=u*3;
      weight+=confidence[u];
      for(let k=0;k<3;k++){
        min[k]=Math.min(min[k],points[offset+k]);
        max[k]=Math.max(max[k],points[offset+k]);
      }
      for(const a of [u-w,u+w,u-1,u+1]){
        if(a<0||a>=n||seen[a]||!depth[a]||Math.abs(a%w-u%w)>1||
           Math.abs(depth[a]-depth[u])>.045*Math.min(depth[u],depth[a]))continue;
        const dot=normals[offset]*normals[3*a]+normals[offset+1]*normals[3*a+1]+normals[offset+2]*normals[3*a+2];
        const plane=nx*(points[3*a]-points[3*i])+ny*(points[3*a+1]-points[3*i+1])+nz*(points[3*a+2]-points[3*i+2]);
        if(Math.abs(plane)>.023*depth[i]||dot!==0&&dot<.85)continue;
        seen[a]=1;
        queue[end++]=a;
      }
    }
    if(end>=large)patches.push({min,max,count:end,score:weight/end,normal:[nx,ny,nz]});
  }
  if(!patches.length)throw Error('No supported depth patch');
  patches.sort((a,b)=>b.count-a.count);
  patches.length=Math.min(12,patches.length);
  const graph=scene(seed),extent=Math.max(...patches.flatMap(p=>[...p.min,...p.max].map(Math.abs)));
  const span=Math.max(...patches.flatMap(p=>p.max.map((x,k)=>x-p.min[k])));
  const factor=Math.min(50,460/Math.max(.01,extent),90/Math.max(.01,span));
  graph.sources.push({file:info.file,sha256:info.sha256,kind:'image',analyzer:backend});
  const round=x=>Math.round(x*1000)/1000;
  for(const [i,p] of patches.entries()){
    const mid=p.min.map((x,k)=>factor*(x+p.max[k])/2);
    graph.nodes.push({id:'patch'+i,kind:Math.abs(p.normal[1])>.9?'plaza':'rock',yaw:0,
      position:[round(110+mid[0]),0,round(180+mid[2])],
      scale:p.min.map((x,k)=>round(Math.max(3,Math.min(90,factor*(p.max[k]-x))))),
      source:0,evidence:backend+' · '+p.count+' px',confidence:Math.min(.65,p.score),
      unknown:['metric scale','category','yaw','occlusion']});
  }
  const doc=migrate(graph);
  for(const o of doc.objects){o.origin='inferred';o.subtype='depth patch'}
  doc.measurements=[{kind:'point-map',space:'camera',origin:'inferred',metric:'UNKNOWN',
    size:[w,h],valid,backend,designFactor:factor,patches}];
  return validateSemantic(doc);
}
