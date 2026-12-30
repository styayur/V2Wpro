import {atlasTile} from '../stream/memory.js';
import {isCosmos,cosmosTile,cosmosPath,cosmosEnvelope} from '../stream/cosmos.js';
import {Triangle,Vector3} from 'three';
import {basin,geography,stage,watershed,network,size,geoPose} from '../stream/index.js';
import {geometryRules,readProject} from './project.js';
import {compileScene} from './scene.js';
import {tileBounds,outside,coordinatesPerGroup} from './tile-index.js';
const round=x=>Math.round(x*1000)/1000;
const coord=x=>Math.floor(x/size);

// Audit the transmitted Float32 triangles, including objects and ceilings.
// Only the owner emits an anchor's mesh. Other tiles read its footprint
// for plots, vegetation and grading. Links also read endpoint lifts.
// Preserve ordering and the complete river, road and gallery inputs.
export function packetKey(project,rules,x,z){
  if(isCosmos(project.theme))return JSON.stringify([project.generator,project.theme,project.seed,x,z,rules,project.atlas?.styles]);
  const {plan,paths=[],...global}=rules;
  const dependencies=plan.map(n=>{
    if(n.kind==='bend'||n.kind==='waypoint'||coord(n.x)===x&&coord(n.z)===z)return n;
    const {h,yaw,lift,...footprint}=n;
    if(lift&&paths.some(e=>e.from===n.id||e.to===n.id))footprint.lift=lift;
    return footprint;
  });
  // Exact serialized inputs are the key. No truncated digest is trusted.
  return JSON.stringify([project.generator,project.theme,project.seed,x,z,global,paths,dependencies],
    (_,v)=>Object.is(v,-0)?'-0':v);
}

export function inspector(project,cache){
  const {theme,seed}=project,rules=geometryRules(project.rules);
  const model=isCosmos(theme)?null:basin(theme,seed,rules),tiles=new Map();
  function tile(x,z){
    const key=x+','+z;
    if(!tiles.has(key)){
      if(tiles.size>=99)throw RangeError('99 tile budget');
      const build=()=>{
        const p=project.atlas?atlasTile(project.atlas,x,z):isCosmos(theme)?cosmosTile(theme,seed,x,z,false,rules):geography(theme,seed,x,z,rules);
        return Object.assign(p,tileBounds(p.positions));
      };
      const p=cache?cache(packetKey(project,rules,x,z),build):build();
      tiles.set(key,p);
    }
    return tiles.get(key);
  }
  const tri=new Triangle(),a=new Vector3(),q=new Vector3();
  function distance(x,y,z,max=12){
    if(![x,y,z,max].every(Number.isFinite)||max<0||max>100)throw RangeError('probe');
    let d=max;
    for(let i=coord(x-max);i<=coord(x+max);i++)for(let j=coord(z-max);j<=coord(z+max);j++){
      const {positions:p,groups}=tile(i,j);
      a.set(x-i*size,y,z-j*size);
      for(let k=0,start=0;start<p.length;start+=coordinatesPerGroup,k+=6){
        if(outside(groups,k,a,d))continue;
        for(let m=start;m<Math.min(p.length,start+coordinatesPerGroup);m+=9){
          tri.a.fromArray(p,m);tri.b.fromArray(p,m+3);tri.c.fromArray(p,m+6);
          d=Math.min(d,tri.closestPointToPoint(a,q).distanceTo(a));
        }
      }
    }
    return d;
  }
  function path(points,radius=3.2,spacing=3){
    if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(spacing)||spacing<.1||spacing>3)throw RangeError('sphere spacing');
    if(points.length<2||points.length>1000)throw RangeError('path');
    let tested=0,gap=100,length=0,tightest;
    for(let k=1;k<points.length;k++){
      const p=points[k-1],q=points[k],len=Math.hypot(...p.map((x,i)=>x-q[i]));
      const count=Math.max(1,Math.ceil(len/spacing));
      if(!Number.isFinite(len)||tested+count>10000)throw RangeError('sample budget');
      for(let i=0;i<count;i++){
        const pos=p.map((x,j)=>x+(q[j]-x)*(i+.5)/count);
        // A swept segment lies within this enlarged midpoint sphere.
        const margin=distance(...pos)-radius-len/(count*2);
        if(margin<gap){gap=margin;tightest=pos.map(round)}
      }
      tested+=count;length+=len;
    }
    return {clear:gap>0,margin:round(gap),tested,metres:round(length),tightest};
  }
  return {tile,tiles,distance,path,model};
}
export function cavePath(b){
  const x=b.town?-845:-194,z=b.town?550:110;
  const start=b.cave(x,z).a;
  const points=[[start,b.sample(start,z).h+36,z],[start,b.level(z,0)+15,z]];
  const cross=z-220,back=z-660,exit=z-880;
  const along=(from,to,k)=>{
    for(let u=from;u>=to;u-=10)points.push([b.cave(x,u)[k?'b':'a'],b.level(u,k)+15,u]);
  };
  along(z,cross,0);
  points.push([b.cave(x,cross).b,b.level(cross,0)+15,cross]);
  along(cross,back,1);
  points.push([b.cave(x,back).b,b.level(back,0)+15,back]);
  along(back,exit,0);
  const a=b.cave(x,exit).a;
  points.push([a,b.sample(a,exit).h+36,exit]);
  return points;
}

export function assess(project){
  return inspectScene(project).report;
}

// The inspector, bindings and all safety checks are fresh on every call.
export function inspectScene(project,cache){
  const inspector0=inspector(project,cache);
  const {model:b,tile,tiles,path}=inspector0;
  const {theme,seed}=project,rules=b.r;
  const failures=[],anchors=[];
  const seen=new Set();
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)tile(i,j);
  for(const p of rules.plan){
    const t=tile(coord(p.x),coord(p.z)),a=b.sample(p.x,p.z);
    const span=t.spans.find(s=>s.id.endsWith('.anchor.'+p.id));
    const vertices=span?span.end-span.first:0;
    const bend=p.kind==='bend';
    const actual=bend?t.trace.some(v=>v.id===p.id)&&t.liquid.length>0&&Math.abs(a.flow.axis-p.x)<.01:vertices>0;
    if(!actual)failures.push(p.id+' absent');
    if(p.kind==='hall'){
      const house=t.lots.find(l=>l.id===p.id);
      const margin=a.flow.shore-Math.hypot(p.w,p.d)/2;
      if(!house||margin<=0)failures.push(p.id+' floodplain');
      if(Math.abs(p.z-110)<p.d/2+8||Math.abs(Math.abs(p.x-110)-170)<p.w/2+8)failures.push(p.id+' arterial');
    }
    if(actual)seen.add(p.id);
    anchors.push({id:p.id,kind:p.kind,x:p.x,z:p.z,vertices,shore:round(a.flow.shore),actual});
  }
  const edges=project.sources.find(s=>s.kind==='scene')?.graph.edges??[];
  const fulfilled=edges.filter(e=>seen.has(e.from)&&seen.has(e.to)&&
    ['west','east','north','south','route','flows'].includes(e.relation)).length;
  const route=b.roads.slice().reverse().map(p=>[p.x,stage(p.z)+18,p.z]);
  const transit=route.length>=2?path(route):null;
  if(transit&&!transit.clear)failures.push('route blocked');
  const cave=path(cavePath(b));
  if(!cave.clear)failures.push('cave blocked');
  const cells=watershed(theme,seed,rules,110,110,17);
  const net=network(theme,seed,rules),map=new Map(net.nodes.map(p=>[p.id,p]));
  if(net.edges.some(e=>map.get(e.from).level<map.get(e.to).level))failures.push('uphill segment');
  const biomes=new Set();
  let triangles=0,trees=0,wet=0;
  for(const t of tiles.values()){
    triangles+=t.positions.length/9;trees+=t.details.trees;wet+=t.details.waterCells;
    for(const k of Object.keys(t.biomes))biomes.add(k);
  }
  const overview=geoPose(theme,seed,rules,'overview');
  const dry=1-cells.areas.boundary/cells.total;
  const score=round(40*(seen.size/Math.max(rules.plan.length,1))+
    20*(edges.length?fulfilled/edges.length:1)+10*dry+Math.min(biomes.size,7)*2+
    Math.min(8,cave.margin)+(transit?Math.min(8,transit.margin):8)-100*failures.length);
  return {geometry:inspector0,report:{score,failures,anchors,confirmedDirectionalEdges:fulfilled,edges:edges.length,
    triangles,trees,wet,biomes:[...biomes],downhill:net.edges.length,areas:cells.areas,filled:cells.fill,cave,transit,overview}};
}

export function iterate(g,budget=4){
  if(!Number.isInteger(budget)||budget<1||budget>8)throw RangeError('budget 1–8');
  const history=[];
  let best;
  for(let k=0;k<budget;k++){
    try{
      const options=k===0?{}:{seed:(g.seed+Math.imul(k,7919))>>>0,
        rules:{erosion:[.42,.76,.89,.57][k%4],rain:[.82,.9,.74][k%3]},
        dz:g.theme==='estuary'?[0,36,83,116,130,-36,-65,-92][k]:0};
      const project=compileScene(g,options),metrics=assess(project);
      history.push({k,options,metrics});
      if(!metrics.failures.length&&(!best||best.metrics.score<metrics.score))best={k,project,metrics};
    }catch(error){history.push({k,failures:[error.message]})}
  }
  return {best,history};
}

// The design curve is sampled at the same longitudinal stations as the deck.
// Every point of each chord is within the midpoint sphere. Add the standard
// M Δz² / 8 interpolation remainder for the continuous route between stations.
export function surveyCoast(input){
  const p=readProject(input),{theme,seed}=p;
  if(!isCosmos(theme))throw RangeError('Cosmos world required');
  const r=geometryRules(p.rules),envelope=cosmosEnvelope(theme,seed,r);
  const path=cosmosPath(theme,seed,r),geometry=inspector(p);
  const stations=Array.from({length:265},(_,i)=>path(180-10*i));
  const route=geometry.path(stations,r.hull+envelope.curvature*100/8,1.5);
  return {envelope,route,scope:'static design curve',outside:'UNKNOWN'};
}
