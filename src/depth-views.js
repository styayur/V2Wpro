import {Matrix4,Vector3} from 'three';
import {locateView} from './perception.js';
import {extractPatches} from './depth-scene.js';
import {validateSemantic} from './semantic.js';

// A vote requires both label support and optical depth agreement. Denominators
// include missing, occluded and out-of-frame pixels so a sliver cannot win.
function votes(from,to,transform){
  const {width,height,fx,fy,cx,cy}=to.calibration;
  const counts=from.doc.objects.map(()=>new Uint32Array(to.doc.objects.length));
  const p=new Vector3();
  for(let i=0;i<from.labels.length;i++){
    const a=from.labels[i]-1;
    if(a<0)continue;
    p.fromArray(from.points,i*3).applyMatrix4(transform);
    const z=-p.z;
    if(!(z>0))continue;
    const x=Math.round(cx+fx*p.x/z),y=Math.round(cy-fy*p.y/z);
    if(x<0||y<0||x>=width||y>=height)continue;
    const k=y*width+x,b=to.labels[k]-1;
    if(b>=0&&Math.abs(to.depth[k]-z)<=.03*Math.min(z,to.depth[k]))counts[a][b]++;
  }
  return counts.map((row,i)=>{
    const count=from.doc.measurements[0].patches[i].count;
    const best=Math.max(...row);
    return best>=12&&best>.6*count?{index:row.indexOf(best),coverage:best/count}:null;
  });
}

const check=(ok,why)=>{if(!ok)throw Error('Depth views · '+why)};
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);

// A correction is tied to the raw target packet. Reject mixed models and
// check each region separately before mutual projection.
function regionalDepth(packet,r,report){
  const {width:w,height:h,depth,confidence}=packet;
  const {axis,cut,gain,regions,globalLoss,localLoss,translationClosure,rotationClosure}=r;
  const drift=r.method==='drift-pnp/1';
  check(!Object.hasOwn(r,'depthScale')&&(r.folds===4||!drift&&!Object.hasOwn(r,'folds'))&&
    Array.isArray(regions)&&regions.length===(drift?4:2)&&regions.every(d=>
      d&&Number.isSafeInteger(d.heldOut)&&d.heldOut>=8&&Number.isSafeInteger(d.verified)&&
      d.verified<=d.heldOut&&d.verified>=.7*d.heldOut)&&
    [translationClosure,rotationClosure,globalLoss,localLoss].every(v=>Number.isFinite(v)&&v>=0)&&
    translationClosure<=.005&&rotationClosure<=.35*Math.PI/180&&
    globalLoss>=.003&&globalLoss<=.030001&&localLoss<.5*globalLoss,'local depth evidence');
  check([w,h].every(k=>Number.isInteger(k)&&k>=3)&&Array.isArray(depth)&&
    depth.length===w*h&&depth.length<=1048576,'depth size');
  Object.assign(report,{method:r.method,...(r.folds?{folds:r.folds}:{}),
    globalLoss,localLoss,translationClosure,rotationClosure});
  if(drift){
    check(!Object.hasOwn(r,'cut')&&!Object.hasOwn(r,'axis')&&!Object.hasOwn(r,'seamSupport')&&
      regions.every(d=>!Object.hasOwn(d,'scale'))&&Array.isArray(gain)&&
      gain.length===3&&gain.every(Number.isFinite),'depth drift evidence');
    const [c,a,b]=gain,extent=(Math.abs(a)+Math.abs(b))*.5;
    check(2*extent>=.05&&c-extent>=1/1.15&&c+extent<=1/.85,'depth drift corners');
    Object.assign(report,{gain:[...gain],regions:regions.map(({heldOut,verified})=>({heldOut,verified}))});
    return {...packet,depth:depth.map((d,i)=>Number.isFinite(d)?
      d/(c+a*((i%w)/(w-1)-.5)+b*(Math.floor(i/w)/(h-1)-.5)):0)};
  }
  const horizontal=axis==='x',stride=horizontal?1:w;
  check(!Object.hasOwn(r,'gain')&&['x','y'].includes(axis)&&
    Number.isSafeInteger(cut)&&cut>0&&cut<(horizontal?w:h)&&
    regions.every(d=>Number.isFinite(d.scale)&&d.scale>=.85&&d.scale<=1.15),'local depth evidence');
  const [left,right]=regions.map(d=>d.scale);
  const n=horizontal?h:w;
  let supported=0;
  const valid=i=>Number.isFinite(depth[i])&&depth[i]>1e-4&&depth[i]<1e5&&
    (!confidence||Number.isFinite(confidence[i])&&confidence[i]>0&&confidence[i]<=1);
  for(let line=0;line<n;line++){
    const b=horizontal?line*w+cut:cut*w+line,a=b-stride;
    if(valid(a)&&valid(b)&&Math.abs(Math.log(depth[b]*right/(depth[a]*left)))<.03)supported++;
  }
  check(Math.abs(Math.log(right/left))>=.05&&supported>=.55*n,'unsupported depth seam');
  Object.assign(report,{axis,cut,seamSupport:supported/n,
    regions:regions.map(({scale,heldOut,verified})=>({scale,heldOut,verified}))});
  return {...packet,depth:depth.map((d,i)=>Number.isFinite(d)?d*((horizontal?i%w:Math.floor(i/w))<cut?left:right):0)};
}

// Keep the first camera's design coordinates and IDs. Other views may support
// a reference patch. They cannot rewrite shape, certify scale, or fill a hole.
export function depthViews(reference,others,seed=8131){
  check(Array.isArray(others)&&others.length>0&&others.length<=7,'views');
  check(digest(reference.info.sha256),'identity');
  const base=extractPatches(reference.packet,reference.info,seed),{doc}=base;
  const used=new Set([reference.info.sha256]);
  for(const o of doc.objects)o.support=[{source:0,evidence:o.evidence,origin:'inferred',confidence:o.confidence}];
  for(const {info,packet,registration:r} of others){
    check(digest(info.sha256)&&r.reference===reference.info.sha256&&r.current===info.sha256,'wrong depth pair');
    check(!used.has(info.sha256),'duplicate view');
    used.add(info.sha256);
    check(packet.origin==='inferred'&&['INFERRED','UNKNOWN'].includes(r.status),'provenance');
    const source=doc.sources.length;
    doc.sources.push({file:info.file,sha256:info.sha256,kind:'model',analyzer:'depth-reprojection/1'});
    const report={kind:'depth-reprojection',source,metric:'UNKNOWN',status:'UNKNOWN',links:[]};
    doc.measurements.push(report);
    if(r.status==='UNKNOWN'){report.reason='no rigid estimate';continue}
    const pose=locateView(r.pairs);
    if(pose.status!=='INFERRED'||pose.inliers.length<6){
      report.reason='insufficient rigid support';continue;
    }
    let aligned=packet;
    if(r.method==='local-pnp/1'||r.method==='drift-pnp/1'){
      aligned=regionalDepth(packet,r,report);
    }else if(Object.hasOwn(r,'depthScale')){
      check(!Object.hasOwn(r,'gain')&&!Object.hasOwn(r,'regions')&&
        r.method==='reciprocal-pnp/1'&&Number.isFinite(r.depthScale)&&r.depthScale>=.85&&r.depthScale<=1.15&&
        Number.isSafeInteger(r.heldOut)&&r.heldOut>=8&&Number.isSafeInteger(r.verified)&&r.verified<=r.heldOut&&
        r.verified>=.7*r.heldOut&&[r.translationClosure,r.rotationClosure].every(n=>Number.isFinite(n)&&n>=0)&&
        r.translationClosure<=.005&&r.rotationClosure<=.35*Math.PI/180,'relative depth evidence');
      check(Array.isArray(packet.depth)&&packet.depth.length<=1048576,'depth size');
      aligned={...packet,depth:packet.depth.map(d=>Number.isFinite(d)?d*r.depthScale:0)};
      Object.assign(report,{method:r.method,depthScale:r.depthScale,heldOut:r.heldOut,verified:r.verified});
    }else check(!Object.hasOwn(r,'gain')&&!Object.hasOwn(r,'regions')&&!Object.hasOwn(r,'method'),'relative depth method');
    const current=extractPatches(aligned,info,seed);
    const mat=new Matrix4().fromArray(pose.matrix);
    const forward=votes(current,base,mat),reverse=votes(base,current,mat.clone().invert());
    for(const [index,m] of forward.entries()){
      if(!m||reverse[m.index]?.index!==index)continue;
      const target=doc.objects[m.index],other=current.doc.objects[index];
      const coverage=Math.min(m.coverage,reverse[m.index].coverage);
      target.support.push({source,origin:'inferred',confidence:Math.min(target.confidence,other.confidence,coverage),
        evidence:'mutual projection · '+other.id+' · '+Math.round(100*coverage)+'%'});
      report.links.push({from:other.id,to:target.id,coverage});
    }
    if(report.links.length)Object.assign(report,{status:'INFERRED',pose});
    else report.reason='no mutual depth support';
  }
  return validateSemantic(doc);
}
