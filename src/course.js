import {readAtlas,atlasPath,atlasRoute,reviseAtlas,proposeAtlas} from '../stream/memory.js';
import {makeAtlasProject} from './project.js';
import {inspector,surveyCoast} from './survey.js';

const check=(ok,why)=>{if(!ok)throw RangeError('Course · '+why)};
const bounded=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const vector=(p,limit)=>Array.isArray(p)&&p.length===3&&Array.from(p).every(v=>bounded(v,-limit,limit));
const norm=p=>Math.hypot(...p);
const dot=(p,q)=>p.reduce((sum,value,i)=>sum+value*q[i],0);
const diff=(p,q)=>p.map((v,i)=>v-q[i]);
const clamp=x=>Math.max(0,Math.min(1,x));
const lerp=(p,d,t)=>p.map((v,i)=>v+d[i]*t);
const stations=264,stride=10;
// Bounds on |dx/dz| and |dy/dz| from the two lateral harmonics, vertical
// harmonic and the global frequency cap in cosmos.alignment.
const rate=Math.hypot(1,18*(.74+.26*1.71)/147,6*.79/147);

function checkObstacles(list){
  check(Array.isArray(list)&&list.length<=32,'obstacle count');
  const ids=new Set();
  for(const o of list){
    check(typeof o?.id==='string'&&o.id.length>0&&o.id.length<=80&&!ids.has(o.id)&&
      vector(o.origin,1e6)&&vector(o.velocity,2000)&&bounded(o.radius,.01,1000)&&
      bounded(o.drift??0,0,100)&&bounded(o.through,.01,1e5),'forecast');
    ids.add(o.id);
  }
}

// Each obstacle is a sphere for the entire forecast, translated at a fixed
// velocity. A bounded velocity error grows its position uncertainty linearly.
// The aircraft enters at speed at 'delay'. There is no claim for a pre-roll.
export function planPassage(input,obstacles,{fractions=[1,.85,.65],delays=[0,1,3]}={}){
  const a=readAtlas(input);
  checkObstacles(obstacles);
  for(const [items,min,max] of [[fractions,.2,1],[delays,0,600]]){
    check(Array.isArray(items)&&items.length&&items.length<=8&&
      Array.from(items).every(value=>bounded(value,min,max)),'speed or start time');
  }
  const {route,envelope}=surveyCoast(makeAtlasProject(a));
  const path=atlasPath(a);
  const points=Array.from({length:stations+1},(_,i)=>path(180-i*stride));
  const interpolation=envelope.curvature*stride**2/8;
  const trials=[];
  for(const fraction of fractions)for(const delay of delays){
    const axial=a.rules.designSpeed*fraction/rate,dt=stride/axial,arrival=delay+stations*dt;
    let tightest=null,blockedBy=null,unknown=!route.clear||route.margin<=.0005;
    for(const obstacle of obstacles){
      const {velocity,origin,id,radius,drift=0,through}=obstacle;
      if(through<arrival)unknown=true;
      for(let i=0;i<stations;i++){
        const start=delay+i*dt;
        // A forecast that ends halfway through a chord can still prove a
        // hit in its known prefix. Never extrapolate a collision beyond it.
        if(start>through)break;
        const observed=Math.min(1,(through-start)/dt);
        const p=diff(points[i],lerp(origin,velocity,start));
        const d=diff(diff(points[i+1],points[i]),velocity.map(v=>v*dt));
        const lambda=dot(d,d)>0?Math.min(observed,clamp(-dot(p,d)/dot(d,d))):0;
        const at=Math.min(through,start+dt*lambda),nominal=norm(lerp(p,d,lambda))-a.rules.hull-radius;
        // Outward allowance includes both the interpolation residual and a
        // floating point guard larger than one ULP over the input domain.
        const error=interpolation+drift*Math.min(through,start+dt)+1e-6;
        const margin=nominal-error;
        if(!tightest||margin<tightest.margin)tightest={id,at,margin};
        const upperMargin=nominal+error;
        if(upperMargin<0&&(!blockedBy||at<blockedBy.at))blockedBy={id,at,upperMargin};
        if(margin<=0)unknown=true;
      }
    }
    trials.push({fraction,delay,axial,arrival,tightest,blockedBy,status:blockedBy?'BLOCKED':unknown?'UNKNOWN':'CLEAR'});
  }
  const choice=trials.filter(t=>t.status==='CLEAR').sort((u,v)=>u.arrival-v.arrival)[0]??null;
  const status=choice?'CLEAR':trials.every(t=>t.status==='BLOCKED')?'BLOCKED':'UNKNOWN';
  return {status,choice,trials,staticMargin:route.margin-.0005,outside:'UNKNOWN'};
}

// A reproducible exercise. The target crosses the lane exactly when the
// fastest candidate reaches it. Traffic changes its lateral speed only.
export function crossingForecast(input){
  const a=readAtlas(input),[x,y,z]=atlasPath(a)(-260);
  const speed=12+16*a.traffic,when=(180-z)*rate/a.rules.designSpeed;
  return [{id:'crossing',origin:[x-speed*when,y,z],velocity:[speed,0,0],radius:8,drift:.01,through:600}];
}

// Lipschitz branch-and-bound over the transmitted full-detail surfaces.
// A close midpoint alone need not imply contact. Split ambiguous chords;
// a budget exhaustion never counts as a successful or a failed flight.
function chord(probe,a,b,hull,depth=0){
  const delta=diff(b,a),p=lerp(a,delta,.5);
  const d=probe(...p,40);
  if(d<=hull)return {status:'IMPACT',point:p};
  if(d>hull+norm(delta)*.5)return {status:'OPEN',near:d<=32};
  if(depth>=10)return {status:'UNKNOWN',point:p};
  const left=chord(probe,a,p,hull,depth+1);
  if(left.status==='IMPACT')return left;
  // A tangent near the start can exhaust the left branch. The right half
  // can still contain an explicit witness. Neither half can clear the other.
  const right=chord(probe,p,b,hull,depth+1);
  if(right.status==='IMPACT')return right;
  if(left.status==='UNKNOWN')return left;
  return right.status==='OPEN'?{status:'OPEN',near:d<=32}:right;
}

// A scripted controller, independent of the game. Guide pursues the curve,
// glide crosses towards whichever wharf was selected, and manual supplies a
// fixed neutral-input baseline. Learn a gentler lead after a failed attempt.
export function flyCourse(input,strategy,response='progress'){
  check(['progress','count'].includes(response),'response');
  const a=readAtlas(input),r=a.rules,path=atlasPath(a),gates=atlasRoute(a);
  check(['manual','guide','glide'].includes(strategy),'strategy');
  const incidents=a.archive.filter(f=>f.strategy===strategy&&f.impacts);
  const failures=incidents.length;
  const lead=1.25+Math.min(1,failures*.25);
  const wing=strategy==='glide'?(a.revision%2?-1:1)*Math.max(46,92-21*failures):0;
  const speed=Math.min(r.designSpeed,strategy==='glide'?65:strategy==='guide'?120:99)*(.91-.05*Math.min(3,failures));
  const max=Math.min(r.acceleration,speed**2/r.turnRadius,speed*r.maneuver);
  const {distance:probe}=inspector(makeAtlasProject(a));
  const points=[path(180)],step=1/12;
  let p=points[0],vx=0,vy=0,near=0,distance=0,peakBank=0,peakHeight=p[1],passed=0;
  let status='FINISHED',witness=null;
  for(let tick=1;tick<=1500&&p[2]>-1140;tick++){
    const z=p[2]-speed*lead,target=path(z);
    const excursion=clamp((180-z)/520);
    // Repeated impacts can occupy the same niche even as the witness
    // advances. Fade the excursion near earlier failures. The recorded
    // distance is a progress cue only, never a collision certificate.
    const progress=distance+lead*speed;
    const avoidance=response==='count'?1:incidents.reduce((gain,f)=>{
      const tau=(progress-f.distance)/(lead*speed*2);
      return gain*(1-.8*Math.exp(-.5*tau*tau));
    },1);
    target[0]+=wing*excursion*excursion*(3-2*excursion)*avoidance;
    if(wing)target[1]-=10*excursion*avoidance;
    const ax=2*(target[0]-p[0]-lead*vx)/lead**2,ay=2*(target[1]-p[1]-lead*vy)/lead**2;
    const scale=strategy==='manual'?0:Math.min(1,max/Math.max(1e-9,Math.hypot(ax,ay)));
    vx+=ax*scale*step;vy+=ay*scale*step;
    const limit=speed/2/Math.max(1e-9,Math.hypot(vx,vy));
    if(limit<1){vx*=limit;vy*=limit}
    const vz=Math.sqrt(speed**2-vx*vx-vy*vy);
    const q=lerp(p,[vx,vy,-vz],step);
    const contact=chord(probe,p,q,r.hull);
    if(contact.status!=='OPEN'){
      status=contact.status;witness={from:p,intended:q,point:contact.point};break;
    }
    for(const gate of gates){
      const g=gate.position;
      if(p[2]>=g.z&&q[2]<g.z){
        const [x,y]=lerp(p,diff(q,p),(p[2]-g.z)/(p[2]-q[2]));
        if(Math.hypot(x-g.x,y-g.y)<=gate.radius)passed++;
      }
    }
    if(contact.near)near++;
    distance+=norm(diff(p,q));
    peakBank=Math.max(peakBank,Math.abs(Math.atan2(ax*scale,9.81)));
    peakHeight=Math.max(peakHeight,q[1]);points.push(q);p=q;
  }
  if(!witness&&p[2]>-1140)status='UNKNOWN';
  const samples=points.length,elapsed=step*(samples-1);
  const flight={theme:a.theme,seed:a.seed,strategy,samples,elapsed,distance,meanSpeed:elapsed?distance/elapsed:0,
    peakBank,nearFraction:near/Math.max(1,samples-1),impacts:Number(status==='IMPACT'),passed,peakHeight};
  return {status,flight,points,witness,controls:{lead,speed,wing,response}};
}

export function runCourse(input,rounds=3,response='progress'){
  let atlas=readAtlas(input);
  check(Number.isInteger(rounds)&&rounds>=1&&rounds<=12,'rounds');
  const trials=[];
  let skipped=0;
  for(let i=0;i<rounds;i++){
    // Burn proposal IDs, never archive undecided trials. Repeating the
    // very same proposal on the same geometry cannot resolve a tangent.
    const origin=skipped?readAtlas({...atlas,revision:atlas.revision+skipped}):atlas;
    const candidate=proposeAtlas(origin);
    const result=flyCourse(candidate.atlas,candidate.strategy,response);
    trials.push({atlas:candidate.atlas,reason:candidate.reason,...result});
    if(result.status==='UNKNOWN'){skipped++;continue}
    skipped=0;
    atlas=reviseAtlas(candidate.atlas,{kind:'flight',flight:result.flight});
  }
  return {format:'v2w-course/1',atlas,trials};
}
