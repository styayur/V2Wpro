import {size,mix,ease} from './field.js';

const clip=x=>Math.min(1,Math.max(0,x));
const step=size/4,reach=4;
const neighbours=[];
for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
  if(i||j)neighbours.push([i,j,step*Math.hypot(i,j)]);
}

// A tile owns its cache, never the downstream boundary. Every node uses the
// same absolute samples. Truncate upstream *distance*, not the search at a
// tile edge. A tributary on a cold load agrees with a warm neighbouring tile.
export function catchment(raw,weather,rules,f){
  const nodes=new Map();
  const wind=f.unit(5531)<.5?-1:1;
  function node(i,j){
    const id=i+','+j;
    let q=nodes.get(id);
    if(!q){
      const x=i*step,z=j*step;
      const w=weather(x,z);
      q={i,j,h:raw(x,z,w).height,season:w.season,flux:[]};
      nodes.set(id,q);
    }
    return q;
  }
  function drain(p){
    if(p.adjacent)return p;
    p.adjacent=[];p.slope=0;p.slump=0;
    for(const [i,j,d] of neighbours){
      const q=node(p.i+i,p.j+j);
      p.adjacent.push(q);
      const grade=(p.h-q.h)/d;
      if(grade>p.slope){p.slope=grade;p.next=q}
      // Opposite signs on a shared talus edge. Clip the exchange per edge.
      p.slump-=Math.sign(grade)*Math.min(.85,Math.max(0,Math.abs(grade)-.67)*d*.028);
    }
    const lift=p.h-node(p.i-wind,p.j).h;
    const exposure=clip(.5+lift/85);
    p.rain=clip(rules.rain*(.48+exposure*.91)*(.76+.48*p.season));
    p.flux[0]=p.h>0?p.rain:0;
    return p;
  }
  function flux(p,t){
    drain(p);
    if(p.flux[t]===undefined){
      let q=p.flux[0];
      for(const a of p.adjacent)if(drain(a).next===p)q+=.93*flux(a,t-1);
      p.flux[t]=q;
    }
    return p.flux[t];
  }
  function erode(p){
    return p.cut??=Math.min(14,4.5*Math.sqrt(flux(p,reach))*Math.max(0,p.slope-.035)**.8);
  }
  function evolve(i,j){
    const p=drain(node(i,j));
    if(p.epoch)return p.epoch;
    const q=flux(p,reach);
    let deposit=0;
    for(const a of p.adjacent)if(drain(a).next===p){
      // Imported sediment settles where the receiving reach loses gradient.
      deposit+=erode(a)*clip(1-p.slope/a.slope)*.48;
    }
    return p.epoch={discharge:q,rainfall:p.rain,thermal:p.slump,incision:erode(p),
      deposition:Math.min(9,deposit),slope:p.slope};
  }
  return (x,z)=>{
    const w=weather(x,z),a=raw(x,z,w),strength=w.watershed;
    if(!strength)return a;
    const u=x/step,v=z/step,i=Math.floor(u),j=Math.floor(v);
    const p=evolve(i,j),q=evolve(i+1,j),s=evolve(i,j+1),t=evolve(i+1,j+1);
    const blend=k=>mix(mix(p[k],q[k],u-i),mix(s[k],t[k],u-i),v-j);
    const discharge=blend('discharge'),rainfall=blend('rainfall');
    const incision=blend('incision'),deposition=blend('deposition'),thermal=blend('thermal');
    // Protect the established apron, shipping channel and descent corridor.
    const influence=strength*ease(clip((Math.abs(x-110)-112)/52));
    const height=a.height+influence*(thermal+deposition-incision);
    const runoff=mix(a.runoff,1-Math.exp(-discharge*.45),influence);
    const sediment=mix(a.sediment,deposition/9,influence);
    const temperature=clip(a.temperature+strength*(w.season-.5)*.52);
    const moisture=mix(a.moisture,clip(rainfall*.65+runoff*.53),strength);
    const access=clip(a.access*(1-influence*.34*clip(blend('slope'))));
    const pressure=clip(a.pressure*(1+influence*(.34*sediment-.51*runoff+.2*access)));
    return {height,runoff,sediment,moisture,temperature,access,pressure,
      basin:{strength,season:w.season,wind,discharge,rainfall,incision,deposition,thermal}};
  };
}

// Connect the tram to the hinterland along increasing distance from the
// channel. Every border socket is selected by its own sample. One cell can
// terminate at an inland yard without forcing its neighbour to build a road.
export function freightPlan({x,X,Z,sample},railHeight){
  const sign=Math.sign(x),station=Math.abs(x)===1,span=station?5:10;
  const deck=railHeight(Z+165)+4,gradeLimit=.14;
  const point=(i,v)=>{
    const u=sign>0?size-(span-i)*22:(span-i)*22;
    const a=sample(X+u,Z+v),h=Math.max(8,a.height+5);
    const demand=a.pressure*(.3+.7*a.access);
    // Both ends of a cross-cell line meet at the same grade. A local
    // excavation is preferable to a road ascending a cliff vertically.
    const delta=Math.min(i,span-i)*22*gradeLimit;
    return {u,v,h:Math.min(deck+delta,Math.max(deck-delta,h)),base:a.height,
      wet:a.runoff,demand,weight:a.basin?.strength??0};
  };
  const entry=point(0,165),exit=point(span,165);
  const left=entry.weight>.12?0:1,right=exit.weight>.12?span:span-1;
  if(left&&right!==span&&point(span/2,165).weight<=.12)return null;
  const slices=[];
  for(let i=left;i<=right;i++){
    if(i===0||i===span){slices.push([i?exit:entry]);continue}
    const row=[];
    for(let v=station?121:33;v<=187;v+=22)row.push(point(i,v));
    slices.push(row);
  }
  // First place an access line through the unserved lots. Then let demand
  // grow near its stations and price a second alignment against that demand.
  function solve(previous){
    let front=[];
    for(const [i,slice] of slices.entries()){
      const next=[];
      for(const p of slice){
        const growth=previous?Math.exp(-Math.abs(p.v-previous[i].v)/30)*p.demand:0;
        const cost=1.2*p.wet+Math.abs(p.h-p.base-5)/36-2.4*p.demand-1.5*growth;
        if(!i){next.push({p,cost,prior:null});continue}
        let best;
        for(const a of front){
          const shift=Math.abs(a.p.v-p.v);
          if(shift>22)continue;
          const grade=Math.abs(p.h-a.p.h)/Math.hypot(22,shift);
          const turn=a.prior?Math.abs(p.v-2*a.p.v+a.prior.p.v):0;
          const score=a.cost+cost+2.8*grade**2+.012*(shift+turn);
          if(!best||score<best.cost)best={p,cost:score,prior:a};
        }
        if(best)next.push(best);
      }
      front=next;
    }
    const result=[];
    let last=front.reduce((a,b)=>a.cost<b.cost?a:b);
    for(;last;last=last.prior)result.unshift(last.p);
    return result;
  }
  const path=solve(solve());
  // The lower envelope of equal-slope cones gives the largest profile
  // under all targets with |dh| <= 0.14 |dx|. Endpoint cones cannot depress
  // either socket because all targets were clamped to the feasible band.
  for(let i=1;i<path.length;i++)path[i].h=Math.min(path[i].h,path[i-1].h+22*gradeLimit);
  for(let i=path.length-2;i>=0;i--)path[i].h=Math.min(path[i].h,path[i+1].h+22*gradeLimit);
  // Reassert exact shared values after floating-point accumulation.
  if(!left)path[0].h=deck;
  if(right===span)path.at(-1).h=deck;
  function grade(x,z){
    const a=sample(x,z),u=x-X,v=z-Z;
    const station=sign*(u-path[0].u)/22;
    if(station<0||station>path.length-1)return a;
    const k=Math.min(Math.floor(station),path.length-2),t=station-k;
    const offset=Math.abs(mix(path[k].v,path[k+1].v,t)-v);
    if(offset>=31)return a;
    const target=mix(path[k].h,path[k+1].h,t)-3;
    // The centre can move 10 m between adjacent mesh samples. Allow one
    // further sample and the deck half-width before tapering the cut.
    const height=mix(a.height,Math.min(a.height,target),ease(clip((31-offset)/7)));
    return {...a,height};
  }
  // Reserve the whole parcel footprint, including the reach of a crane.
  const distance=(u,v)=>{
    let best=Infinity;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b.u-a.u,dz=b.v-a.v;
      const t=clip(((u-a.u)*dx+(v-a.v)*dz)/(dx*dx+dz*dz));
      best=Math.min(best,Math.hypot(u-a.u-t*dx,v-a.v-t*dz));
    }
    return best;
  };
  return {path,distance,grade};
}
