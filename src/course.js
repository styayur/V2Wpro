import {readAtlas,atlasPath,atlasRoute,reviseAtlas,proposeAtlas,pilotTarget,makeAtlas,atlasIdentity} from '../stream/memory.js';
import {makeAtlasProject} from './project.js';
import {inspector,surveyCoast} from './survey.js';
import {size} from '../stream/field.js';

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

// A 12 Hz chord may overshoot the finish by a different amount on each
// approach. Keep the historical whole-chord verdict. Separately check the
// exact finish and a common 10 m longitudinal continuation at constant
// velocity. Never count a collision in the continuation as a safer flight.
function finish(probe,a,b,hull,distance){
  const delta=diff(b,a),q=(-1140-a[2])/delta[2];
  const end=lerp(a,delta,q),tail=delta.map(v=>v*(-10/delta[2]));
  const through=chord(probe,a,end,hull).status;
  const after=chord(probe,end,lerp(end,tail,1),hull).status;
  let hit=null;
  if(through==='OPEN'&&after==='IMPACT'){
    // Prefix intersection is monotone even across several disjoint
    // obstacles. An ambiguous prefix cannot tighten either bound.
    let clear=0,blocked=1;
    for(let i=0;i<14;i++){
      const mid=(clear+blocked)/2;
      const status=chord(probe,end,lerp(end,tail,mid),hull).status;
      if(status==='UNKNOWN')break;
      if(status==='IMPACT')blocked=mid;
      else clear=mid;
    }
    hit=[10*clear,10*blocked];
  }
  return {through,after,hit,position:end,distance:distance+q*norm(delta),margin:probe(...end,40)-hull};
}

// A scripted controller, independent of the game. Guide pursues the curve,
// glide crosses towards whichever wharf was selected, and manual supplies a
// fixed neutral-input baseline. Learn a gentler lead after a failed attempt.
export function flyCourse(input,strategy,response='progress',pilot){
  return simulate(input,strategy,response,pilot);
}
function simulate(input,strategy,response,pilot,distanceProbe){
  check(['progress','count','station'].includes(response)&&
    (response==='station'?strategy==='glide'&&pilot:pilot===undefined),'response');
  const a=readAtlas(input),r=a.rules,path=atlasPath(a),gates=atlasRoute(a);
  check(['manual','guide','glide'].includes(strategy),'strategy');
  if(pilot)pilotTarget(a,180,pilot);
  const incidents=a.archive.filter(f=>f.strategy===strategy&&f.impacts&&!f.pilot);
  const failures=incidents.length;
  const lead=pilot?.lead??1.25+Math.min(1,failures*.25);
  const wing=pilot?.wing??(strategy==='glide'?(a.revision%2?-1:1)*Math.max(46,92-21*failures):0);
  const speed=pilot?.speed??Math.min(r.designSpeed,strategy==='glide'?65:strategy==='guide'?120:99)*(.91-.05*Math.min(3,failures));
  const max=Math.min(r.acceleration,speed**2/r.turnRadius,speed*r.maneuver);
  const probe=distanceProbe??inspector(makeAtlasProject(a)).distance;
  const points=[path(180)],step=1/12;
  let p=points[0],vx=0,vy=0,near=0,distance=0,peakBank=0,peakHeight=p[1],passed=0;
  let status='FINISHED',witness=null,terminal=null;
  for(let tick=1;tick<=1500&&p[2]>-1140;tick++){
    const z=p[2]-speed*lead,target=pilot?pilotTarget(a,z,pilot):path(z);
    const excursion=clamp((180-z)/520);
    // Repeated impacts can occupy the same niche even as the witness
    // advances. Fade the excursion near earlier failures. The recorded
    // distance is a progress cue only, never a collision certificate.
    const progress=distance+lead*speed;
    const avoidance=pilot?0:response==='count'?1:incidents.reduce((gain,f)=>{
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
    if(q[2]<=-1140)terminal=finish(probe,p,q,r.hull,distance);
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
  if(pilot){
    const {drop,avoid}=pilot;
    flight.pilot={lead,speed,wing,drop,avoid:avoid.slice()};
    if(status==='IMPACT')flight.impactZ=witness.point[2];
  }
  return {status,flight,points,witness,terminal,controls:{lead,speed,wing,response}};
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

// A paired experiment: compare identical controls on both landscapes before
// accepting a new district. The path must actually leave the centreline and
// descend toward the wharf. Finishing alone can reward a collapsed policy.
function wharf(atlas,pilot,origin,probe){
  const trial=simulate(atlas,'glide','station',pilot,probe);
  const path=atlasPath(atlas);
  let exposure=0,closest=null,bank=0,turn=0;
  for(const [i,p] of trial.points.entries()){
    const [x,y]=path(p[2]);
    if(Math.abs(x-p[0])>=24&&y-p[1]>=2)exposure++;
    if(i<2)continue;
    const v=diff(p,trial.points[i-1]),w=diff(trial.points[i-1],trial.points[i-2]);
    const curvature=norm(diff(v,w))/norm(v)**2;
    if(curvature>turn){turn=curvature;closest=p[2]}
    bank+=Math.abs(Math.atan2((v[0]-w[0])*144,9.81));
  }
  const length=trial.points.length;
  return {...trial,atlas,origin,exposure:exposure/length,
    meanBank:bank/Math.max(1,length-2),peakCurvature:turn,turnZ:closest};
}
const qualifies=t=>t.status==='FINISHED'&&t.terminal?.through==='OPEN'&&t.terminal.after==='OPEN'&&t.exposure>=.18;
const preferred=(a,b)=>b.flight.passed-a.flight.passed||b.exposure-a.exposure||a.meanBank-b.meanBank;
const better=(a,b)=>b.flight.distance-a.flight.distance;
const side=p=>Math.sign(p.wing);
const defaults=(a,wing)=>({wing,lead:1.4,speed:Math.min(59.15,a.rules.designSpeed),drop:10,avoid:[]});
function adapt(parent,archive){
  const p=parent.flight.pilot;
  if(parent.status!=='IMPACT'){
    return {...p,wing:side(p)*Math.min(96,Math.abs(p.wing)+9),drop:Math.min(14,p.drop+1)};
  }
  // Only reuse counterexamples on this side. Merge overlapping stations
  // instead of driving a product of penalties toward zero.
  const stations=[parent.flight.impactZ,...p.avoid];
  for(const f of archive)if(f.impacts&&f.pilot&&side(f.pilot)===side(p))stations.push(f.impactZ);
  const avoid=[];
  for(const z of stations){
    if(avoid.every(v=>Math.abs(z-v)>p.speed*p.lead))avoid.push(z);
    if(avoid.length===4)break;
  }
  return {...p,avoid,wing:side(p)*Math.max(36,Math.abs(p.wing)-13),
    lead:Math.min(2.3,p.lead+.12),drop:Math.max(4,p.drop-1)};
}

function district(atlas,trial,generation){
  const point=trial.witness?.point??trial.points[Math.floor(trial.points.length*(.45+.12*(generation%4)))];
  const x=Math.floor(point[0]/size),z=Math.floor(point[2]/size);
  const old=atlas.styles.find(s=>s.x===x&&s.z===z);
  if(!old&&atlas.styles.length===48)return atlas;
  const recover=trial.status==='IMPACT';
  // Keep hand-painted weather and morphology, and never remove a district
  // override, shrink the aircraft or slow the pilot to buy a success.
  return reviseAtlas(atlas,{...old,kind:'style',x,z,radius:old?.radius??2.5,
    baySpacing:recover?39:20,industry:recover?.42:.92,verticality:recover?.88:1.29,
    canopy:recover?.71:.3,age:recover?.76:.24});
}

// Finite, resumable selection on local triangles. A donor is a second atlas.
// Its controller must finish there before being tried, unchanged, on the
// recipient. Re-test on the recipient even for a previously stored success.
export function evolveCourse(input,rounds=2,donor){
  let atlas=readAtlas(input);
  check(Number.isInteger(rounds)&&rounds>=1&&rounds<=4,'generations');
  const themes=['shipyard','strait','highport'];
  const source=donor?readAtlas(donor):makeAtlas(themes[(themes.indexOf(atlas.theme)+1)%3],(atlas.seed+17)>>>0);
  check(atlasIdentity(source)!==atlasIdentity(atlas),'identical donor');
  const archive=a=>a.archive.filter(f=>!f.impacts&&f.pilot&&f.pilot.speed<=a.rules.designSpeed);
  const donors=[];
  const sourceProbe=inspector(makeAtlasProject(source)).distance;
  let transfer=null;
  function learn(p,origin){
    const trial=wharf(source,p,origin,sourceProbe);
    donors.push(trial);
    if(qualifies(trial))transfer=trial.flight.pilot;
    return trial;
  }
  // First retest resident policies. If none survive, learn from the
  // source's own contact stations. The recipient has no say in these
  // positions and never edits them before the direct transfer trial.
  for(const f of archive(source).filter(f=>f.pilot.speed<=atlas.rules.designSpeed).slice(-2)){
    learn(f.pilot,'resident');
    if(transfer)break;
  }
  let migrant=defaults(source,source.seed%2?-84:84);
  migrant.speed=Math.min(migrant.speed,atlas.rules.designSpeed);
  for(let i=0;!transfer&&i<4;i++){
    const trial=learn(migrant,i?'adapted':'donor');
    if(trial.status==='UNKNOWN')break;
    if(trial.status!=='IMPACT')break;
    migrant=adapt(trial,source.archive);
  }
  const generations=[];
  let policy=archive(atlas).at(-1)?.pilot??defaults(atlas,atlas.seed%2?-84:84);
  for(let i=0;i<rounds;i++){
    const probe=inspector(makeAtlasProject(atlas)).distance;
    const parent=wharf(atlas,policy,'incumbent',probe);
    const next=adapt(parent,atlas.archive);
    const trials=[parent];
    function propose(p,origin){
      const same=q=>p.wing===q.wing&&p.drop===q.drop&&p.lead===q.lead&&p.speed===q.speed&&
        p.avoid.length===q.avoid.length&&p.avoid.every((z,j)=>z===q.avoid[j]);
      if(!trials.some(t=>same(t.flight.pilot)))trials.push(wharf(atlas,p,origin,probe));
    }
    propose(next,'mutation');
    if(transfer)propose(transfer,'transfer');
    // Direct, memory-free control. A transfer that only rediscovers this
    // pass has no demonstrated advantage over the fixed policy.
    propose(defaults(atlas,48),'fixed');
    if(trials.every(t=>side(t.flight.pilot)===side(policy)))propose({...next,wing:-next.wing,avoid:[]},'opposite');
    const candidate=district(atlas,parent,(atlas.revision+i)%4);
    const childProbe=inspector(makeAtlasProject(candidate)).distance;
    const child=atlasIdentity(candidate)===atlasIdentity(atlas)?[]:
      trials.map(t=>wharf(candidate,t.flight.pilot,t.origin,childProbe));
    const different=child.some((t,j)=>{
      const prior=trials[j];
      return t.status!=='UNKNOWN'&&prior.status!=='UNKNOWN'&&(t.status!==prior.status||
        Math.abs(t.flight.distance-prior.flight.distance)>2*atlas.rules.hull||
        Math.abs(t.flight.nearFraction-prior.flight.nearFraction)>.02);
    });
    const solutions=child.filter(qualifies);
    const varied=new Set(solutions.map(t=>side(t.flight.pilot))).size>1;
    const admitted=different&&solutions.length>0&&trials.every((t,j)=>!qualifies(t)||qualifies(child[j]))&&
      (varied||child.some(t=>t.status==='IMPACT'));
    if(admitted)atlas=candidate;
    const tested=admitted?child:trials;
    const winner=tested.filter(qualifies).sort(preferred)[0];
    const failure=tested.filter(t=>t.status==='IMPACT').sort(better)[0];
    // The archive can retain counterexamples, but never pending flights
    // or degenerate finishes. Only adopt results from the selected terrain.
    for(const t of tested)if(qualifies(t)||t.status==='IMPACT')
      atlas=reviseAtlas(atlas,{kind:'flight',flight:t.flight});
    const selected=winner??failure;
    generations.push({trials,child,admitted,different,selected:selected?.origin??null});
    if(!selected)break;
    policy=winner?winner.flight.pilot:adapt(failure,atlas.archive);
  }
  return {format:'v2w-evolution/1',atlas,donors,generations};
}
