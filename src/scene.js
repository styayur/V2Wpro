// World coordinates in metres. Image space is a top-down design projection.
// Screen evidence alone never establishes depth or a geographic location.
import {Matrix4,Vector3,Quaternion} from 'three';
import {boundDocument} from './morph.js';
import {makeProject} from './project.js';
import {geoRules} from '../stream/geography.js';
export const sceneVersion='v2w-scene/1';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const f=x=>Math.round(x*1000)/1000;
const check=(ok,key)=>{if(!ok)throw Error('Scene · '+key)};
const relations=['adjacent','west','east','north','south','overlaps','occludes','route','flows','bank','contains','faces'];
const kinds=['bend','hall','plaza','grove','rock','beacon','waypoint'];
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6);
export function readScene(g){
  boundDocument(g);
  check(g?.version===sceneVersion&&['snowmelt','estuary'].includes(g.theme)&&g.seed===(g.seed>>>0),'version');
  check(Array.isArray(g.sources)&&g.sources.length>0&&g.sources.length<=8&&
    g.sources.every(s=>s&&typeof s.file==='string'&&s.file.length<=240&&
      ['image','video','text','glb','human','agent','model'].includes(s.kind)&&
      (s.sha256===undefined||/^[a-f0-9]{64}$/.test(s.sha256))),'source');
  check(Array.isArray(g.nodes)&&g.nodes.length&&g.nodes.length<=40&&Array.isArray(g.edges)&&g.edges.length<=128,'size');
  const ids=new Set();
  for(const n of g.nodes){
    check(typeof n.id==='string'&&/^[a-z][a-z0-9_-]{0,36}$/i.test(n.id)&&!ids.has(n.id)&&kinds.includes(n.kind),'object');
    ids.add(n.id);
    check(vec(n.position)&&vec(n.scale)&&n.scale.every(x=>x>0)&&Number.isFinite(n.yaw)&&Math.abs(n.yaw)<=Math.PI,'transform');
    check(Number.isFinite(n.confidence)&&n.confidence>=0&&n.confidence<=1&&Number.isInteger(n.source)&&
      g.sources[n.source]&&Array.isArray(n.unknown)&&n.unknown.every(k=>typeof k==='string')&&
      typeof n.evidence==='string'&&n.evidence.length<=380,'evidence');
  }
  for(const e of g.edges)check(ids.has(e.from)&&ids.has(e.to)&&e.from!==e.to&&relations.includes(e.relation)&&
      Number.isFinite(e.confidence)&&e.confidence>=0&&e.confidence<=1,'relation');
  check(g.intent&&typeof g.intent==='object'&&!Array.isArray(g.intent)&&!Object.hasOwn(g.intent,'plan'),'intent');
  check(Array.isArray(g.shots)&&g.shots.length<=36&&g.shots.every(s=>s&&Number.isFinite(s.start)&&
    Number.isFinite(s.end)&&s.end>=s.start&&Number.isFinite(s.key)&&s.key>=s.start&&s.key<=s.end),'shots');
  check(JSON.stringify(g).length<57000,'budget');
  return g;
}
export function scene(seed=8131,theme='snowmelt'){
  return {version:sceneVersion,theme,seed,sources:[],nodes:[],edges:[],shots:[],intent:{}};
}
function add(g,kind,position,scale,evidence,confidence,unknown=[],yaw=0){
  const node={id:'n'+(g.nodes.length+1),kind,position:position.map(f),scale:scale.map(f),
    yaw:clamp(f(yaw),-Math.PI,Math.PI),source:g.sources.length-1,evidence,confidence,unknown};
  g.nodes.push(node);
  return node;
}
function edge(g,a,b,relation,c=.8){g.edges.push({from:a.id,to:b.id,relation,confidence:c})}

// Read a bounded, static GLB without resolving URIs, trusting accessor bounds
// or running a loader. Include indexed vertices only. Keep hierarchy paths.
export function glbSolids(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u=i=>v.getUint32(i,true);
  check(v.byteLength>=28&&v.byteLength<=64000000&&u(0)===0x46546c67&&u(4)===2&&u(8)===v.byteLength&&
    u(16)===0x4e4f534a&&u(12)<=2000000,'GLB header');
  const bin=28+u(12);
  check(bin<=v.byteLength&&u(bin-4)===0x004e4942&&u(bin-8)===v.byteLength-bin,'binary chunk');
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,bin-8)));
  boundDocument(doc);
  check(doc.asset?.version==='2.0'&&doc.buffers?.length===1&&!doc.buffers[0].uri&&
    Number.isSafeInteger(doc.buffers[0].byteLength)&&doc.buffers[0].byteLength<=v.byteLength-bin&&
    !doc.skins?.length&&!doc.images?.some(i=>Object.hasOwn(i,'uri'))&&!doc.animations?.length&&!doc.extensionsRequired?.length&&doc.nodes?.length<=4096,'static embedded GLB');
  const ref=(arr,i)=>{check(Array.isArray(arr)&&Number.isInteger(i)&&i>=0&&i<arr.length,'index');return arr[i]};
  function accessor(id,index){
    const a=ref(doc.accessors,id),b=ref(doc.bufferViews,a.bufferView);
    const w=index?({5121:1,5123:2,5125:4})[a.componentType]:12;
    const start=b.byteOffset??0,offset=a.byteOffset??0,stride=b.byteStride??w;
    check(w&&b.buffer===0&&!a.sparse&&!a.normalized&&(index?a.type==='SCALAR':a.type==='VEC3'&&a.componentType===5126)&&
      [start,offset,stride,a.count,b.byteLength].every(i=>Number.isSafeInteger(i)&&i>=0&&i<=64000000)&&
      a.count>0&&stride>=w&&stride<=252&&start+b.byteLength<=doc.buffers[0].byteLength&&
      offset+(a.count-1)*stride+w<=b.byteLength,'accessor');
    return {count:a.count,get(i){
      check(i<a.count,'vertex index');
      const p=bin+start+offset+i*stride;
      return index?(w===1?v.getUint8(p):w===2?v.getUint16(p,true):u(p)):
        new Vector3(v.getFloat32(p,true),v.getFloat32(p+4,true),v.getFloat32(p+8,true));
    }};
  }
  const visited=new Set(),solids=[];
  let count=0;
  function visit(id,parent,path){
    const n=ref(doc.nodes,id);
    check(!visited.has(id)&&path.length<32&&n.skin===undefined,'cyclic or shared parent');
    visited.add(id);
    const tr=n.translation??[0,0,0],s=n.scale??[1,1,1],q=n.rotation??[0,0,0,1];
    check(vec(tr)&&vec(s)&&Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&
      Math.abs(Math.hypot(...q)-1)<.002,'TRS');
    if(n.matrix)check(Array.isArray(n.matrix)&&n.matrix.length===16&&n.matrix.every(Number.isFinite)&&
       n.matrix[3]===0&&n.matrix[7]===0&&n.matrix[11]===0&&n.matrix[15]===1,'matrix');
    const local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3(...tr),new Quaternion(...q),new Vector3(...s));
    const mat=parent.clone().multiply(local),trail=[...path,id];
    if(n.mesh!==undefined){
      const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity);
      let vertices=0;
      for(const p of ref(doc.meshes,n.mesh).primitives){
        check((p.mode??4)===4&&!p.targets,'triangle mesh');
        const pos=accessor(p.attributes.POSITION,false),idx=p.indices!==undefined?accessor(p.indices,true):null;
        const n=idx?.count??pos.count;
        count+=n;vertices+=n;
        check(count<=1200000&&n%3===0,'triangle budget');
        for(let k=0;k<n;k++){
          const xyz=pos.get(idx?idx.get(k):k).applyMatrix4(mat).toArray();
          check(vec(xyz),'coordinates');
          for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],xyz[j]);hi[j]=Math.max(hi[j],xyz[j])}
        }
      }
      check(vertices>0,'empty mesh');
      solids.push({path:trail,center:lo.map((v,j)=>(v+hi[j])/2),size:lo.map((v,j)=>hi[j]-v),
        yaw:Math.atan2(mat.elements[2],mat.elements[0]),vertices});
    }
    for(const i of n.children??[])visit(i,mat,trail);
  }
  for(const i of ref(doc.scenes,doc.scene??0).nodes)visit(i,new Matrix4(),[]);
  check(solids.length,'no active meshes');
  return solids;
}
export function addBuilding(g,bytes,source){
  const solids=glbSolids(bytes);
  g.theme='estuary';g.sources.push({...source,kind:'glb',solids:solids.length,vertices:solids.reduce((s,a)=>s+a.vertices,0)});
  const pool=solids.filter(s=>s.size[1]>0&&s.size[0]>0&&s.size[2]>0).sort((a,b)=>b.size[1]-a.size[1]);
  check(pool.length,'no volumetric objects');
  const ext=[0,2].map(j=>[Math.min(...pool.map(p=>p.center[j])),Math.max(...pool.map(p=>p.center[j]))]);
  const factor=Math.min(4,290/Math.max(1,...ext.map(([a,b])=>b-a)));
  const cluster=[];
  // Sample across ranks and banks before accepting similar neighbouring slabs.
  const order=Array.from({length:pool.length},(_,i)=>pool[(i*37)%pool.length]);
  for(const p of new Set([...order,...pool])){
    const [x,z]=ext.map(([a,b],k)=>(p.center[k*2]-(a+b)/2)*factor+(k?-143:406));
    const dims=p.size.map((s,j)=>clamp(s*factor,j===1?6:8,j===1?92:43));
    if(cluster.some(a=>Math.hypot(a.position[0]-x,a.position[2]-z)<Math.max(a.scale[0],a.scale[2],dims[0],dims[2])+8))continue;
    const n=add(g,'hall',[x,p.center[1],z],dims,'node '+p.path.join('/')+' · '+p.vertices+' vertices',.84,['building function','foundation'],p.yaw);
    if(cluster.length){
      const prior=cluster.slice().sort((a,b)=>Math.hypot(a.position[0]-x,a.position[2]-z)-Math.hypot(b.position[0]-x,b.position[2]-z))[0];
      edge(g,prior,n,'adjacent');
      edge(g,prior,n,Math.abs(x-prior.position[0])>Math.abs(z-prior.position[2])?
        x>prior.position[0]?'west':'east':z>prior.position[2]?'north':'south',.97);
    }
    cluster.push(n);
    if(cluster.length>=15||g.nodes.length>=36)break;
  }
  return g;
}

export function addBrief(g,text,source={file:'brief'}){
  check(typeof text==='string'&&text.length<=6000,'brief');
  g.sources.push({...source,kind:'text',text});
  if(/city|town|village|tower|港|镇|城|建筑|塔/i.test(text))g.theme='estuary';
  if(/forest|grove|树|林/i.test(text))g.intent.forest=.96;
  if(/gorge|canyon|峡谷/i.test(text))Object.assign(g.intent,{relief:1.37,erosion:.29});
  if(/snow|cold|雪|寒/i.test(text))g.intent.temperature=-.17;
  const count=clamp(Number(/(\d{1,2})\s*(?:座|栋|个|towers?|houses?|halls?)/i.exec(text)?.[1]??1),1,6);
  const west=/west|left|西|左/i.test(text),north=/north|北/i.test(text);
  const bank=west?-1:1;
  const river=/river|河|江/i.test(text);
  if(river&&!g.nodes.some(n=>n.kind==='bend')){
    let last;
    for(const z of [-260,0,260]){
      const a=add(g,'bend',[110,0,z],[50,1,22],'river',.9,['survey']);
      if(last)edge(g,last,a,'flows');last=a;
    }
  }
  if(/tower|house|hall|塔|楼|屋|厅/i.test(text)){
    let last;
    for(let i=0;i<count;i++){
      const a=add(g,'hall',[110+bank*235,0,(north?-190:55)+i*52],[22,52,19],'count and bank',.92,['facade']);
      if(last)edge(g,last,a,'north',.98);last=a;
      const r=g.nodes.find(n=>n.kind==='bend');
      if(r)edge(g,a,r,west?'west':'east',.96);
    }
  }
  if(/forest|grove|树|林/i.test(text))add(g,'grove',[110+bank*174,0,north?-160:180],[77,20,80],'vegetation',.79,['species']);
  if(!g.nodes.length)add(g,'beacon',[266,0,110],[6,22,6],'fallback marker',.2,['object','depth','classification']);
  return g;
}
export function compileScene(input,options={}){
  const g=readScene(input),dx=options.dx??0,dz=options.dz??0;
  check([dx,dz].every(k=>Number.isFinite(k)&&Math.abs(k)<=154),'offset');
  const plan=g.nodes.map(n=>({id:n.id,kind:n.kind,x:f(n.position[0]+dx),z:f(n.position[2]+dz),
    w:n.scale[0],d:n.scale[2],h:n.scale[1],yaw:n.yaw}));
  const links=new Map(plan.map(p=>[p.id,p]));
  // Directional constraints are binding. Resolve conflicts explicitly in the editor.
  for(const e of g.edges){
    const a=links.get(e.from),b=links.get(e.to);
    if(e.relation==='west')check(a.x<b.x,'west of '+b.id);
    if(e.relation==='east')check(a.x>b.x,'east of '+b.id);
    if(e.relation==='north')check(a.z<b.z,'north of '+b.id);
    if(e.relation==='south')check(a.z>b.z,'south');
    if(e.relation==='flows')check(a.kind==='bend'&&b.kind==='bend'&&a.z<b.z,'river order');
    if(e.relation==='route')check(a.kind==='waypoint'&&b.kind==='waypoint'&&a.z>b.z,'route');
  }
  const rules=geoRules(g.theme,{...g.intent,...options.rules,plan});
  return makeProject(g.theme,options.seed??g.seed,'Geogenesis · '+g.sources[0].file.slice(0,64),rules,
    [{kind:'scene',graph:g,placement:[dx,dz]}]);
}
