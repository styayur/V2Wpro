import {Matrix4,Vector3} from 'three';
import {migrate,validateSemantic} from './semantic.js';
import {scene} from './scene.js';

const check=(ok,key)=>{if(!ok)throw Error('Perception · '+key)};
const finite=x=>Number.isFinite(x)&&Math.abs(x)<=1e6;
const position=p=>Array.isArray(p)&&p.length===3&&p.every(finite);
const v=p=>new Vector3().fromArray(p);
const value=x=>Number.isFinite(x)&&x>=0&&x<=1;

// Optical z in, right handed +Y up, camera looking down -Z out.
// Zero depth / confidence marks an unknown sample. No model can certify a measurement.
export function pointMap(packet){
  const {width:w,height:h,fx,fy,cx,cy,depth:input,confidence:score,backend}=packet;
  const n=w*h;
  check([w,h].every(x=>Number.isInteger(x)&&x>=3)&&n<=4194304&&
    [fx,fy].every(x=>finite(x)&&x>0)&&finite(cx)&&finite(cy)&&
    input?.length===n&&(!score||score.length===n)&&typeof backend==='string'&&backend.length<=100,'frame');
  const depth=new Float32Array(n),points=new Float32Array(3*n),normals=new Float32Array(3*n);
  const confidence=new Float32Array(n);
  for(let i=0;i<n;i++){
    const z=input[i],c=score?score[i]:.5;
    if(!finite(z)||z<=0||!value(c)||c===0)continue;
    const x=(i%w-cx)*z/fx,y=(cy-Math.floor(i/w))*z/fy;
    if(!finite(x)||!finite(y))continue;
    depth[i]=z;confidence[i]=c;
    points[3*i]=x;points[3*i+1]=y;points[3*i+2]=-z;
  }
  const dx=new Vector3(),dy=new Vector3(),tmp=new Vector3();
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,z=depth[i];
    if(!z||Math.max(Math.abs(depth[i-1]-z),Math.abs(depth[i+1]-z),
       Math.abs(depth[i-w]-z),Math.abs(depth[i+w]-z))>.12*z)continue;
    dx.fromArray(points,(i+1)*3).sub(tmp.fromArray(points,(i-1)*3));
    dy.fromArray(points,(i-w)*3).sub(tmp.fromArray(points,(i+w)*3));
    dx.cross(dy).normalize().toArray(normals,3*i);
  }
  return {width:w,height:h,depth,points,normals,confidence,backend,origin:'inferred',metric:'UNKNOWN'};
}

export async function inferGeometry(backend,frame,{signal}={}){
  signal?.throwIfAborted();
  const result=await backend.infer(frame,{signal});
  signal?.throwIfAborted();
  check(result.width===frame.width&&result.height===frame.height,'resolution');
  return pointMap({...result,backend:backend.id});
}

function basis(a,b,c){
  const x=b.clone().sub(a),other=c.clone().sub(a);
  const z=x.clone().cross(other);
  if(Math.min(x.length(),other.length())<1e-5||z.length()<1e-4*x.length()*other.length())return;
  x.normalize();z.normalize();
  return new Matrix4().makeBasis(x,z.clone().cross(x),z).setPosition(a);
}

// Deterministic minimal-set consensus on paired local / world landmarks.
// Only rigid alignment is supported. Unknown scale requires an external anchor.
export function locateView(pairs,tolerance=.05){
  check(Array.isArray(pairs)&&pairs.length<=24&&finite(tolerance)&&tolerance>0,'landmarks');
  const a=[],b=[];
  for(const {local,world} of pairs){
    check(position(local)&&position(world),'pair');
    a.push(v(local));b.push(v(world));
  }
  const n=a.length,errors=new Float64Array(n),probe=new Vector3();
  let best,ambiguous=false;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let k=j+1;k<n;k++){
    const local=basis(a[i],a[j],a[k]),world=basis(b[i],b[j],b[k]);
    if(!local||!world)continue;
    const matrix=world.multiply(local.invert());
    const inliers=[];
    let sum=0;
    for(let m=0;m<n;m++){
      errors[m]=probe.copy(a[m]).applyMatrix4(matrix).distanceToSquared(b[m]);
      if(errors[m]<=tolerance*tolerance){sum+=errors[m];inliers.push(m)}
    }
    if(inliers.length<Math.max(3,Math.floor(n/2)+1))continue;
    const rms=Math.sqrt(sum/inliers.length);
    if(!best||inliers.length>best.inliers.length||inliers.length===best.inliers.length&&rms<best.rms-1e-9){
      best={matrix,inliers,rms};ambiguous=false;
    }else if(inliers.length===best.inliers.length&&Math.abs(rms-best.rms)<1e-9&&
      a.some(p=>p.clone().applyMatrix4(matrix).distanceTo(p.clone().applyMatrix4(best.matrix))>tolerance))
      ambiguous=true;
  }
  if(!best||ambiguous)return {status:'UNKNOWN',reason:ambiguous?'ambiguous pose':'insufficient rigid consensus'};
  return {status:'INFERRED',matrix:best.matrix.toArray(),inliers:best.inliers,rms:best.rms};
}

export function registerScene(views,{seed=8131,theme='snowmelt',gate=2}={}){
  check(Array.isArray(views)&&views.length>=1&&views.length<=8&&finite(gate)&&gate>0,'views');
  const graph=scene(seed,theme),tracks=[],issues=[],poses=[];
  for(const [index,{source,pairs,detections}] of views.entries()){
    check(['image','video','glb','text'].includes(source.kind)&&Array.isArray(detections)&&detections.length<=40,'observations');
    const pose=locateView(pairs);
    poses.push(pose);
    if(pose.status==='UNKNOWN'){issues.push({index,reason:pose.reason});continue}
    const matrix=new Matrix4().fromArray(pose.matrix);
    const sourceId=graph.sources.length;
    graph.sources.push({...source,analyzer:'landmarks/1'});
    const items=detections.map(d=>{
      check(position(d.center)&&position(d.scale)&&d.scale.every(x=>x>0)&&value(d.confidence),'detection');
      const center=v(d.center).applyMatrix4(matrix);
      const near=tracks.filter(o=>center.distanceTo(v(o.position))<=gate);
      return {d,center,near};
    });
    for(const {d,center,near} of items){
      if(!d.confidence){issues.push({index,reason:'unknown detection'});continue}
      if(near.length>1||near.length===1&&items.filter(i=>i.near.includes(near[0])).length!==1){
        issues.push({index,reason:'ambiguous identity',ids:near.map(o=>o.id)});continue;
      }
      const confidence=d.confidence/(1+pose.rms/gate);
      const evidence='registered '+source.kind+' '+index;
      const support={source:sourceId,origin:'inferred',confidence,evidence};
      const match=near[0];
      if(match){
        if(match.kind!==d.kind){
          issues.push({index,reason:'conflicting category',id:match.id,kinds:[match.kind,d.kind]});
          match.unknown.push('category');continue;
        }
        const total=match.support.reduce((s,o)=>s+o.confidence,0);
        match.position=v(match.position).lerp(center,confidence/(total+confidence)).toArray();
        match.support.push(support);
        match.confidence=Math.max(match.confidence,confidence);
      }else{
        tracks.push({id:'track'+(tracks.length+1),kind:d.kind,position:center.toArray(),
          scale:[...d.scale],yaw:0,unknown:['metric scale','yaw','function'],...support,support:[support]});
      }
    }
  }
  if(!tracks.length)return {status:'UNKNOWN',poses,issues,doc:null};
  graph.nodes=tracks.map(({origin,support,...o})=>o);
  const doc=migrate(graph);
  for(const [i,o] of doc.objects.entries()){
    o.origin='inferred';o.support=tracks[i].support;
    if(!i)continue;
    const a=doc.objects.slice(0,i).sort((a,b)=>v(a.position).distanceTo(v(o.position))-v(b.position).distanceTo(v(o.position)))[0];
    const dx=a.position[0]-o.position[0],dz=a.position[2]-o.position[2];
    if(Math.max(Math.abs(dx),Math.abs(dz))<=gate)continue;
    const relation=Math.abs(dx)>Math.abs(dz)?(dx<0?'west':'east'):(dz<0?'north':'south');
    doc.relations.push({from:a.id,to:o.id,relation,strength:'soft',confidence:Math.min(a.confidence,o.confidence),
      priority:30,source:o.source,gap:0});
  }
  doc.measurements.push({kind:'registered-views',poses,issues,metric:'UNKNOWN'});
  return {status:'INFERRED',poses,issues,doc:validateSemantic(doc)};
}
