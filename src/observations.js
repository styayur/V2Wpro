import {scene,glbSolids,addBuilding} from './scene.js';
import {frameSize,observe,addImage,darkChannel} from './vision.js';
import {migrate,validateSemantic} from './semantic.js';
const [w,h]=frameSize;
const round=n=>Math.round(n*1000)/1000;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const at=(x,y)=>y*w+x;
function observation(g,kind,x,z,width,height,depth,evidence,confidence,unknown){
  const node={id:'n'+(g.nodes.length+1),kind,position:[round(x),0,round(z)],
    scale:[width,height,depth],yaw:0,source:0,evidence,confidence,unknown};
  g.nodes.push(node);
  return node;
}
function link(g,a,b,relation,confidence){
  g.edges.push({from:a.id,to:b.id,relation,confidence});
}

// Segment by local luminance and chroma. Connected pixels must also stay
// near the seed colour to avoid walking all the way across a gradient.
// In cool tree shadows the wide cyan runs can be wider than the stream.
// Search for a thin blue core separately. Accept only a long, smooth trace
// through consecutive rows, with a substantial span in the image.
function thinChannel(rgb){
  let prev=[],best=[];
  for(let y=4;y<h-4;y+=6){
    const blue=x=>{
      const i=3*at(x,y),b=rgb[i+2];
      return b-rgb[i]>6&&b-rgb[i+1]>3;
    };
    const next=[];
    for(let x=0;x<w;){
      if(!blue(x)){x++;continue}
      const start=x;
      while(x<w&&blue(x))x++;
      if(x-start<2||x-start>8)continue;
      const p={x:(x+start)/2,y,w:x-start};
      let path=[p];
      for(const a of prev){
        const delta=p.x-a.at(-1).x;
        if(Math.abs(delta)>18||a.length>1&&Math.abs(delta-a.at(-1).x+a.at(-2).x)>10)continue;
        if(a.length>=path.length)path=[...a,p];
      }
      if(path.length>best.length)best=path;
      next.push(path);
    }
    prev=next;
  }
  return best.length>=7&&Math.abs(best.at(-1).x-best[0].x)>=w/4?best:null;
}

export function inspectFrame(rgb,time=0){
  if(rgb.length!==w*h*3||!Number.isFinite(time))throw Error('Invalid RGB sample');
  const l=new Uint8Array(w*h),seen=new Uint8Array(w*h);
  for(let i=0;i<l.length;i++)l[i]=(2*rgb[3*i]+5*rgb[3*i+1]+rgb[3*i+2])>>3;
  const regions=[],lines=[],features=[];
  const contrast=(i,j)=>Math.max(...[0,1,2].map(c=>Math.abs(rgb[3*i+c]-rgb[3*j+c])));
  let energy=0,vertical=0,horizontal=0;
  for(let i=0;i<l.length;i++){
    if(seen[i])continue;
    const q=[i];seen[i]=1;
    let left=w,right=0,top=h,bottom=0,perimeter=0;
    const mean=[0,0,0];
    for(let n=0;n<q.length;n++){
      const k=q[n],x=k%w,y=k/w|0;
      left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
      for(let c=0;c<3;c++)mean[c]+=rgb[3*k+c];
      for(const j of [x?k-1:-1,x<w-1?k+1:-1,k-w,k+w]){
        if(j<0||j>=l.length||contrast(k,j)>24||contrast(i,j)>58){perimeter++;continue}
        if(!seen[j]){seen[j]=1;q.push(j)}
      }
    }
    if(q.length>=65)regions.push({bounds:[left,top,right,bottom],area:q.length,perimeter,
      rgb:mean.map(n=>Math.round(n/q.length)),fill:round(q.length/((right-left+1)*(bottom-top+1)))});
  }
  for(let x=1;x<w-1;x++){
    let run=0;
    for(let y=1;y<h-1;y++){
      const k=at(x,y),gx=Math.abs(l[k+1]-l[k-1]),gy=Math.abs(l[k+w]-l[k-w]);
      energy+=gx+gy;
      if(gx>30&&gx>gy*2){vertical++;run++}
      else {if(run>=7)lines.push([x,y-run,y-1]);run=0}
      if(gy>30&&gy>gx*2)horizontal++;
      if(x%4===0&&y%4===0&&x>=8&&y>=8&&x<w-8&&y<h-8&&Math.min(gx,gy)>9)features.push({x,y,strength:gx+gy});
    }
  }
  regions.sort((a,b)=>b.area-a.area);
  features.sort((a,b)=>b.strength-a.strength);
  return {time,l,mask:observe(rgb,time),thin:thinChannel(rgb),dark:()=>darkChannel(rgb,time),features:features.slice(0,72),regions:regions.slice(0,12),energy:round(energy/l.length),
    lines:lines.slice(0,20),vertical,horizontal};
}

export function photograph(f,info,seed){
  // A sky strip and isolated lakes can supply many blue runs without a
  // channel. Require longitudinal component support AND row continuity.
  for(const alternate of [false,true]){
    const mask=alternate?f.dark?.():f.mask;
    if(!mask)continue;
    const rows=(!alternate&&f.thin)||mask.water;
    const contiguous=rows.filter((p,i)=>i&&Math.abs(p.x-rows[i-1].x)<=3*(p.y-rows[i-1].y)).length;
    const channel=mask.blobs.some(b=>b.cls===3&&b.h>=40&&b.count>=100&&b.count<b.h*w*.55);
    if(channel&&rows.length>=6&&contiguous>=(rows.length-1)*.7&&mask.blobs.some(b=>b.cls===2&&b.count>75)){
      const legacy=addImage(scene(seed),{...mask,water:rows},info);
      if(legacy.sources[0].riverSamples.length){
        const doc=migrate(legacy);
        doc.sources[0].analyzer=alternate?'dark-channel/1':f.thin?'blue-core/1':'opponent-channel/2';
        doc.measurements=[{space:'pixels',size:[w,h],regions:f.regions,contiguous,
          projection:'bank design',flowDirection:null,metricScale:null}];
        for(const n of doc.objects)if(n.kind==='grove'){
          n.origin='procedural';n.unknown.push('extent','position');
        }
        return validateSemantic(doc);
      }
    }
  }
  if(f.energy<2||f.regions.length<2)throw Error('Insufficient contours');
  const g=scene(seed);
  const urban=f.lines.length>=3&&f.vertical>f.horizontal*.55;
  g.theme=urban?'estuary':'snowmelt';
  g.sources.push({...info,kind:'image'});
  for(const [i,r] of f.regions.entries()){
    const [x,y,x1,y1]=r.bounds;
    if(x1-x<4||y1-y<4||x1-x>w*.9||r.area<90)continue;
    const [red,green,blue]=r.rgb;
    const kind=urban&&r.fill>.55?'hall':green>red&&green>blue?'grove':'rock';
    const a=observation(g,kind,urban?330+x*2:((x+x1)/2-w/2)*5+110,(y+y1-h)*3,
      clamp(x1-x,9,65),clamp(y1-y,6,62),clamp(y1-y,9,60),'component '+i+' · '+r.area+' px',.49,
      ['depth','scale','function','occlusion']);
    const near=g.nodes.slice(0,-1).sort((u,v)=>Math.hypot(u.position[0]-a.position[0],u.position[2]-a.position[2])-
      Math.hypot(v.position[0]-a.position[0],v.position[2]-a.position[2]))[0];
    if(near)link(g,near,a,near.position[0]<a.position[0]?'west':near.position[0]>a.position[0]?'east':'adjacent',.72);
    if(g.nodes.length>=7)break;
  }
  if(!g.nodes.length)throw Error('No separable region');
  const doc=migrate(g);
  doc.measurements=[{space:'pixels',size:[w,h],regions:f.regions,verticalLines:f.lines,
    horizontalEdges:f.horizontal,verticalEdges:f.vertical,vanishingPoint:null,
    projection:'designer plan, not calibrated'}];
  return doc;
}

// Local block matching with a runner-up test. Median displacement is
// dominant image flow. It is not assigned to an object or camera in 3D.
function correspondence(a,b){
  const pairs=[];
  for(const p of a.features){
    let first=Infinity,second=Infinity,best;
    for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
      let cost=0;
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        cost+=Math.abs(a.l[at(p.x+i,p.y+j)]-b.l[at(p.x+dx+i,p.y+dy+j)]);
      }
      if(cost<first){second=first;first=cost;best=[dx,dy]}
      else if(cost<second)second=cost;
    }
    if(first<300&&first<second*.74)pairs.push(best);
  }
  if(pairs.length<3)return {inliers:0};
  const median=k=>pairs.map(p=>p[k]).sort((a,b)=>a-b)[pairs.length>>1];
  const dx=median(0),dy=median(1);
  const inliers=pairs.filter(([x,y])=>Math.hypot(x-dx,y-dy)<2).length;
  return {inliers,residuals:pairs.length-inliers,dx,dy};
}
export function film(frames,info,seed){
  if(frames.length<4||frames.length>144)throw Error('Need 4 to 144 frames');
  const shots=[];
  for(let i=0;i<frames.length;i++){
    const f=frames[i],prev=frames[i-1];
    if(prev&&f.time<=prev.time)throw Error('Frame order');
    const delta=prev?prev.l.reduce((n,v,k)=>n+Math.abs(v-f.l[k]),0)/prev.l.length:0;
    if(!prev||delta>=22)shots.push({start:f.time,end:f.time,key:f.time,delta:round(delta),flow:[],best:f});
    const shot=shots.at(-1);
    if(shot.start!==f.time)shot.flow.push(correspondence(prev,f));
    if(f.energy>shot.best.energy){shot.best=f;shot.key=f.time}
    shot.end=f.time;
  }
  const accepted=shots.filter(s=>s.end>s.start&&s.best.energy>=3&&s.best.regions.length>=2);
  if(accepted.length<2||accepted.length>24)throw Error('Insufficient coherent shots or excessive cuts');
  const g=scene(seed);
  g.sources.push({...info,kind:'video',frames:frames.length,rejectedShots:shots.length-accepted.length});
  const measurements=[];
  for(const [i,s] of accepted.entries()){
    const {best,flow,...times}=s;
    const axis=best.regions.slice(0,5).reduce((acc,r)=>{
      acc[0]+=(r.bounds[0]+r.bounds[2])*r.area/2;acc[1]+=r.area;return acc;
    },[0,0]);
    const matches=flow.reduce((n,p)=>n+p.inliers,0);
    const drift=flow.reduce((n,p)=>n+(p.dx??0),0);
    const x=110+clamp((axis[0]/axis[1]-64)*.8+drift*.6,-22,22);
    const depth=clamp(1100/(accepted.length-1),46,135);
    const z=(i-(accepted.length-1)/2)*depth;
    observation(g,'bend',x,z,Math.round(38+35*best.regions[0].area/(w*h)),1,20,
      'shot '+(i+1)+' · image centroid and dominant flow',matches>=8?.61:.38,
      ['scale','depth','camera pose','continuity across cut']);
    // A cut gives no evidence of a downstream relation.
    measurements.push({shot:i,dominantFlowX:drift,inliers:matches,
      residuals:flow.reduce((n,p)=>n+(p.residuals??0),0),centroid:round(axis[0]/axis[1]),
      regions:best.regions.slice(0,3),identityAcrossCut:null,physicalMotion:null,ordering:'editorial'});
    g.shots.push(times);
  }
  const d=migrate(g);
  d.measurements=measurements;
  for(const n of d.objects)n.origin='procedural';
  d.regions=[{id:'basin',kind:'watercourse',members:d.objects.map(n=>n.id),strength:'hard',
    min:[0,-100,-640],max:[220,180,640]}];
  return validateSemantic(d);
}
export function structure(bytes,info,seed){
  const solids=glbSolids(bytes),g=addBuilding(scene(seed),bytes,info);
  const d=migrate(g),components=solids.slice(0,100);
  const bounds=components.map(s=>({path:s.path,vertices:s.vertices,
    min:s.center.map((v,i)=>v-s.size[i]/2),max:s.center.map((v,i)=>v+s.size[i]/2)}));
  const pairs=[];
  for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length&&pairs.length<96;j++){
    const a=bounds[i],b=bounds[j];
    const overlap=a.min.map((lo,k)=>Math.min(a.max[k],b.max[k])-Math.max(lo,b.min[k]));
    const dy=overlap[1];
    if(overlap[0]>0&&overlap[2]>0&&Math.abs(dy)<.01)
      pairs.push({nodes:[i,j],kind:'support candidate',confidence:.67});
    else if(dy>1&&Math.max(overlap[0],overlap[2])>0&&Math.min(overlap[0],overlap[2])<0&&Math.min(overlap[0],overlap[2])>-20)
      pairs.push({nodes:[i,j],kind:'gap',width:-Math.min(overlap[0],overlap[2]),passable:null});
  }
  d.measurements=[{space:'source glTF',bounds,pairs,total:solids.length,truncated:solids.length>bounds.length,
    unknown:['openings','interior','navigation']}];
  return validateSemantic(d);
}
