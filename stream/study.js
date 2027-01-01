import {tidalTile,tidalFleet,tidalVersion,tidalKey} from './tidal.js';
import {size} from './field.js';
import {repairedTidalTile} from './repair-tile.js';
import {radius,local,validate,identify,add} from './tidal-geometry.js';

export function studyTidalFlight(trace,Adapter,{revise=false}={}){
  const {impacts,index,repair}=validate(trace,{allowRepair:true});
  const impactAudit={reported:impacts.length,reproduced:0,unresolved:[]};
  const {theme,seed,positions,opening:original=0}=trace;
  const fixed=new Adapter(),moving=[],resources=[],trials=[];
  const tiles=new Map();
  const first=Math.floor(Math.min(...positions.map(p=>p.z))/size)-1;
  const last=Math.floor(Math.max(...positions.map(p=>p.z))/size)+1;
  // Retain the neighbouring cells and regenerate only the editable column.
  function column(x,opening){
    for(let z=first;z<=last;z++){
      const tile=repair?repairedTidalTile(theme,seed,x,z,false,repair):tidalTile(theme,seed,x,z,false,opening);
      const key=x+','+z;
      tiles.set(key,{positions:tile.positions,spans:tile.spans,origin:{x:x*size,y:0,z:z*size}});
      resources.push(add(fixed,key,tile.positions,x,z));
    }
  }
  function sweep(i,b,r){
    const a=positions[i-1];
    let hit=fixed.sweepSphere(a,b,r);
    // Poses are translations, linearly interpolated within each tick.
    for(const {adapter,pose} of moving){
      const candidate=adapter.sweepSphere(local(a,pose(i-1)),local(b,pose(i)),r);
      if(candidate&&(!hit||candidate.fraction<hit.fraction))hit=candidate;
    }
    return hit;
  }
  function test(opening){
    column(0,opening);
    // Shield recovery replaces the endpoint. Audit the proposed chord on the
    // original geometry before replaying it against any proposed revision.
    const proposed=new Map();
    for(const tick of impacts){
      const row=index.get(tick);
      const hit=row&&sweep(tick,row.target,row.envelope==='shield'?radius+.06:radius);
      if(hit)proposed.set(tick,hit);
      if(opening===original){
        if(hit)impactAudit.reproduced++;
        else impactAudit.unresolved.push(tick);
      }
    }
    if(impactAudit.unresolved.length)return {opening,status:'UNKNOWN',tick:impactAudit.unresolved[0],
      reason:'unreproduced impact'};
    for(let i=1;i<positions.length;i++){
      const hit=proposed.get(i)??sweep(i,positions[i],radius);
      if(hit)return {opening,status:'HIT',tick:i,fraction:hit.fraction,surface:hit.surfaceId,
        chord:proposed.has(i)?'attempted':'recorded',...identify(tiles.get(hit.surfaceId),hit)};
    }
    return {opening,status:'NO_CONTACT',ticks:positions.length-1};
  }
  try{
    for(const {id,positions,pose} of tidalFleet(theme,seed)){
      const adapter=new Adapter();
      moving.push({adapter,pose});
      resources.push(add(adapter,id,positions));
    }
    column(-1,0);column(1,0);
    // A global opening cannot encode a local plan. Do not propose a
    // fresh unpatched key or widen a corrected world on replay.
    for(const opening of revise&&!repair?[0,8,16,24].filter(x=>x>=original):[original]){
      const outcome=test(opening);
      trials.push(outcome);
      if(!outcome.editable)break;
    }
    const selected=!repair&&trials.find(t=>t.status==='NO_CONTACT');
    return {format:'v2w-tidal-study/1',theme,seed,world:tidalVersion,scope:'recorded chords',
      startCell:first,endCell:last,trials,impactAudit,...(repair?{repair}:{}),recommendation:selected?.opening??null,
      revision:selected?{theme:tidalKey(theme,selected.opening),seed}:null,
      interior:'UNKNOWN',coverageOutsideCorridor:'UNKNOWN'};
  }finally{
    fixed.dispose();
    for(const {adapter} of moving)adapter.dispose();
    for(const g of resources)g.dispose();
  }
}
