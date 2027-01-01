import {radius,add} from './tidal-geometry.js';

// Every intercepted attempt gets its own branch. The shield recovery and
// subsequent flight remain observations and are rechecked independently.
export function branches(runs,ticks){
  const list=[];
  for(const [run,{positions,index}] of runs.entries())for(const [tick,{target,envelope}] of index){
    const from=positions[tick-1],x=target.x-from.x,y=target.y-from.y,z=target.z-from.z;
    const point=n=>({x:target.x+n*x,y:target.y+n*y,z:target.z+n*z});
    const end=point(ticks);
    if(list.length>=24||Math.hypot(x,y,z)>2||end.x<0||end.x>220||
        Math.abs(end.y)>1500||end.z< -2640||end.z>220)return null;
    list.push({run,tick,from,point,end,r:radius+(envelope==='shield'?.06:0)});
  }
  return list;
}

// Search rigid, outward-only translations of the intercepted lofts. The
// whole tangent is one chord against a static loft. The complete moving
// scene still needs a tickwise sweep after editing. Endpoints are tested,
// so a non-monotone silhouette may cost slack but cannot certify a miss.
export function supportShifts(owners,cells,probes,Adapter,clearance,limit){
  const edits=[];
  for(const {feature,cell,side,rib} of owners.values()){
    const tile=cells.get('0,'+cell);
    const span=tile.spans.find(s=>s.id===feature);
    const adapter=new Adapter();
    const mesh=add(adapter,feature,tile.positions.slice(3*span.first,3*span.end),0,cell);
    try{
      const clears=mm=>{
        const relative=p=>({x:p.x-side*mm/1000,y:p.y,z:p.z});
        return probes.every(({from,end,r})=>!adapter.sweepSphere(relative(from),relative(end),r+clearance));
      };
      let low=0,high=limit;
      if(!clears(high))return null;
      while(high-low>1){
        const mid=Math.floor((low+high)/2);
        if(clears(mid))high=mid;else low=mid;
      }
      const prefix=feature.slice(0,feature.lastIndexOf('.')+1);
      for(const s of tile.spans)if(s.id.startsWith(prefix)){
        const j=Number(s.id.slice(prefix.length));
        // Least 4 m Lipschitz majorant on the bank's rib chain. Taking
        // the maximum propagates competing demands without adding them.
        const mm=high-4000*Math.abs(j-rib);
        if(mm<=0)continue;
        const prior=edits.find(e=>e.cell===cell&&e.side===side&&e.rib===j);
        if(prior)prior.shift=side*Math.max(Math.abs(prior.shift),mm/1000);
        else edits.push({cell,side,rib:j,shift:side*mm/1000,lift:0});
      }
    }finally{adapter.dispose();mesh.dispose()}
  }
  return edits.length<=24?edits.sort((a,b)=>a.cell-b.cell||a.side-b.side||a.rib-b.rib):null;
}
