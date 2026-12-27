import {scene,readScene,addBrief,addBuilding} from './scene.js';
export {scene,readScene,addBrief,addBuilding};
const W=128,H=80;
export const frameSize=[W,H];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const round=v=>Math.round(v*1000)/1000;
const source=(g,kind,x,z,w,h,d,evidence,confidence,unknown)=> {
  const n={id:'n'+(g.nodes.length+1),kind,position:[round(x),0,round(z)],scale:[round(w),round(h),round(d)],yaw:0,
    source:g.sources.length-1,evidence,confidence,unknown};
  g.nodes.push(n);
  return n;
};
function connect(g,a,b,relation,confidence){g.edges.push({from:a.id,to:b.id,relation,confidence})}

// Connected components on colour-opponent masks. Darkness alone is
// insufficient evidence for a river. Retain bounding boxes and pixel support.
function components(mask){
  const queue=new Int32Array(mask.length),blobs=[];
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    const cls=mask[i];
    let first=0,end=1,x0=W,x1=0,y0=H,y1=0;
    queue[0]=i;mask[i]=0;
    while(first<end){
      const k=queue[first++],x=k%W,y=Math.floor(k/W);
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
      for(const p of [k-W,k+W,x>0?k-1:-1,x<W-1?k+1:-1]){
        if(mask[p]===cls){queue[end++]=p;mask[p]=0}
      }
    }
    if(end>=10)blobs.push({cls,x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0+1,h:y1-y0+1,count:end});
  }
  return blobs.sort((a,b)=>b.count-a.count).slice(0,32);
}
// A narrow dark-green stream can have less blue than its banks. Measure
// darkness relative to the frame and trace one connected component only.
// Uniform shadows, broad lakes and many short runs do not support this route.
export function darkChannel(rgb,seconds=0){
  const mask=new Uint8Array(W*H),light=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++)light[i]=(rgb[i*3]+2*rgb[i*3+1]+rgb[i*3+2])>>2;
  const threshold=light.slice().sort()[mask.length/2]*.78;
  const todo=[];
  let plants=0;
  for(let i=0;i<mask.length;i++){
    const r=rgb[3*i],g=rgb[3*i+1],b=rgb[3*i+2];
    if(light[i]<threshold&&g>r+6&&b>r+2&&g-b<15)mask[i]=3;
    else if(g-r>6&&g-b>8){mask[i]=2;plants++}
  }
  if(plants<mask.length*.08)return;
  const seen=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++){
    if(mask[i]!==3||seen[i])continue;
    const q=[i];seen[i]=1;
    for(const k of q){
      // Allow one missing boundary pixel after RGB downsampling. Do not
      // synthesize water or bridge a gap when recording observed row runs.
      for(const n of [k-W,k+W,k-1,k+1,k-W+1,k+W+1,k-W-1,k+W-1,k-2*W,k+2*W,k-2,k+2]){
        if(mask[n]!==3||seen[n]||Math.abs(k%W-n%W)>2)continue;
        seen[n]=1;q.push(n);
      }
    }
    const height=Math.floor(q.reduce((a,n)=>Math.max(a,n),0)/W)-Math.floor(i/W)+1;
    if(height>=H/2&&q.length>=height*2&&q.length<height*W*.35)todo.push(q);
  }
  if(todo.length!==1)return;
  for(let i=0;i<mask.length;i++)if(mask[i]===3)mask[i]=0;
  for(const i of todo[0])mask[i]=3;
  const result=scan(mask,seconds,undefined,2);
  const xs=todo[0].map(i=>i%W),ys=todo[0].map(i=>Math.floor(i/W));
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  result.blobs=result.blobs.filter(b=>b.cls!==3);
  result.blobs.unshift({cls:3,x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0+1,h:y1-y0+1,count:xs.length});
  return result;
}

export function observe(rgb,seconds=0){
  if(!ArrayBuffer.isView(rgb)||rgb.length!==W*H*3||!Number.isFinite(seconds))throw RangeError('RGB frame');
  const mask=new Uint8Array(W*H),hist=Array(24).fill(0);
  for(let i=0;i<mask.length;i++){
    const r=rgb[i*3],g=rgb[i*3+1],b=rgb[i*3+2];
    const lum=(r+2*g+b)/4;
    const cls=r-b>43&&r-g>18?1:g-r>6&&g-b>8?2:
      b-r>7&&g-r>5&&b>g-15?3:lum>185?4:0;
    mask[i]=cls;
    hist[cls*4+Math.floor(lum/64)]++;
  }
  return scan(mask,seconds,hist,3);
}
function scan(mask,seconds,hist,minWidth){
  const water=[];
  for(let y=4;y<76;y+=6){
    const runs=[];
    for(let x=0;x<W;){
      if(mask[y*W+x]!==3){x++;continue}
      const a=x;while(x<W&&mask[y*W+x]===3)x++;
      if(x-a>=minWidth&&x-a<.62*W)runs.push({x:(x+a)/2,y,w:x-a});
    }
    const last=water.at(-1);
    const cost=a=>Math.abs(a.x-(last?.x??64))-.72*a.w;
    if(runs.length)water.push(runs.sort((a,b)=>cost(a)-cost(b))[0]);
  }
  return {seconds:round(seconds),hist,water,blobs:components(mask)};
}
export function addImage(g,frame,info){
  const plants=frame.blobs.filter(b=>b.cls===2&&b.count>75);
  const bends=frame.water;
  const river=bends.length>=5&&bends.at(-1).y-bends[0].y>=32&&plants.length&&
    frame.blobs.some(o=>o.cls===3&&o.count>80);
  g.sources.push({...info,kind:'image',grid:[W,H],regions:frame.blobs.slice(0,6),riverSamples:river?bends:[]});
  if(river){
    let prev;
    const center=bends.reduce((s,r)=>s+r.x,0)/bends.length;
    for(const p of bends){
      const raw=110+(p.x-center)*3.8;
      const x=clamp(prev?clamp(raw,prev.position[0]-58,prev.position[0]+58):raw,-25,245);
      const n=source(g,'bend',x,(p.y-40)*8,clamp(p.w*3.1,20,96),1,32,
        'row '+p.y+' · x '+p.x+' · width '+p.w,.74,['depth','flow direction','distance']);
      if(prev)connect(g,prev,n,'flows',.5);prev=n;
    }
    const left=source(g,'grove',-68,-68,93,18,86,'green bank regions',.61,['species']);
    const right=source(g,'grove',282,82,82,16,84,'green bank regions',.61,['species']);
    connect(g,left,prev,'bank',.62);connect(g,right,prev,'bank',.62);
    Object.assign(g.intent,{forest:.93,relief:.63,erosion:.92,temperature:.13,rain:.95});
  }else{
    const objects=frame.blobs.filter(p=>p.count<3600&&p.count>=19).slice(0,8);
    if(!objects.length)throw Error('No supported spatial features · 未找到可用结构');
    const nodes=objects.map(p=>source(g,p.cls===2?'grove':p.cls===1?'hall':'rock',
      (p.x-64)*5+110,(p.y-40)*7,clamp(p.w*3,6,85),clamp(p.h*2,5,70),
      clamp(p.w*2,6,61),'region '+[p.x,p.y,p.w,p.h].join(','),.39,['class','occlusion','depth']));
    for(let i=1;i<nodes.length;i++)connect(g,nodes[i-1],nodes[i],'adjacent',.39);
  }
  return g;
}

export function addFilm(g,frames,info){
  if(frames.length<2||frames.length>36)throw RangeError('2–36 samples');
  const shots=[],pairs=[];
  let prev;
  g.sources.push({...info,kind:'video',grid:[W,H]});
  for(const f of frames){
    const change=prev?f.hist.reduce((a,h,i)=>a+Math.abs(h-prev.hist[i]),0)/(2*W*H):1;
    if(change>.33){
      shots.push({start:f.seconds,key:f.seconds,end:f.seconds,delta:round(change),matches:[]});
    }else{
      const used=new Set();
      for(const a of prev.blobs.filter(k=>k.cls===1&&k.w>6)){
        let best,err=Infinity;
        for(const b of f.blobs){
          if(b.cls!==a.cls||b.w<5||used.has(b))continue;
          const e=Math.hypot(b.x-a.x,b.y-a.y)+14*Math.abs(Math.log(b.w/a.w));
          if(e<err){err=e;best=b}
        }
        if(!best||err>15)continue;
        used.add(best);
        const p={t:f.seconds,from:[a.x,a.y,a.w],to:[best.x,best.y,best.w],fit:round(err)};
        pairs.push(p);shots.at(-1).matches.push(p);
      }
    }
    shots.at(-1).end=f.seconds;
    prev=f;
  }
  if(pairs.length<3)throw Error('Insufficient motion matches · 运动对应不足');
  // Do not join object tracks across a shot change. Generate gates only
  // from the shot with the most matched warm contours.
  const matched=shots.reduce((a,b)=>a.matches.length>=b.matches.length?a:b).matches;
  const large=matched.filter(p=>p.from[2]>23&&p.to[2]>23);
  const tracks=large.length>=3?large:matched;
  if(tracks.length<3)throw Error('No continuous shot · 缺少连续镜头');
  const log=tracks.map(p=>Math.log(p.to[2]/p.from[2])).sort((a,b)=>a-b);
  const divergence=log[Math.floor(.63*log.length)];
  const dx=tracks.reduce((s,p)=>s+p.to[0]-p.from[0],0)/tracks.length;
  if(Math.abs(divergence)<=.02)throw Error('No sustained perspective cue for gates · 缺少航门所需的透视证据');
  const directed=divergence>0?'expanding':'contracting';
  Object.assign(g.sources.at(-1),{matches:pairs.length,direction:directed,divergence:round(divergence),dx:round(dx)});
  let last;
  for(const s of shots){
    s.matches=s.matches.slice(0,14);g.shots.push(s);
  }
  for(let i=0;i<8;i++){
    const t=frames[Math.round(i*(frames.length-1)/7)].seconds;
    const p=tracks.filter(a=>a.t===t).sort((a,b)=>b.to[2]-a.to[2])[0]??tracks[Math.floor(i*tracks.length/8)];
    const xx=110+clamp((p.to[0]-64)*1.7+dx*(i-4)*3,-64,64);
    const x=last?clamp(xx,last.position[0]-30,last.position[0]+30):xx;
    const width=clamp(40+p.to[2]*.37,45,82);
    const n=source(g,'waypoint',x,325-i*(71+clamp(Math.abs(divergence)*110,2,19)),width,42,5,
      directed+' · '+p.t+' s · interval '+p.from[2]+' to '+p.to[2],.62,['metric velocity','camera or subject']);
    if(last)connect(g,last,n,'route',.78);
    last=n;
  }
  return g;
}
