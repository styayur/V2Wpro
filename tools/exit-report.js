// Pair only equivalent starts. Report both sides of each timing bracket so
// samples shortly after a deadline cannot silently improve the result.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const [root,out]=process.argv.slice(2);
const pairs=new Map();
let build;
for(const file of readdirSync(root).filter(n=>n.endsWith('.json')).sort()){
  const bytes=readFileSync(join(root,file));
  const r=JSON.parse(bytes);
  const {seed,profile,fraction,turn,held,id,predicted,measured,assisted,forecastMs,climb}=r;
  build??=r.build;
  assert.deepEqual(build,r.build);
  assert(!build.dirty&&r.realtime&&r.relief===1&&!r.errors.length);
  const key=[seed,profile,fraction,turn].join('/');
  const common={seed,profile,fraction,turn,held,id,predicted};
  const pair=pairs.get(key)??{common};
  assert.deepEqual(common,pair.common);
  const name=assisted?'pilot':'control';
  assert(!pair[name]&&climb===(assisted&&predicted.some(p=>p.margin<=1)));
  const last=r.rows.at(-1);
  const windows=measured.map(({seconds,impacts,lastTime})=>{
    const next=r.tail.find(s=>s.t-last.t>=seconds-1e-6);
    assert(next&&next.impacts-last.impacts>=impacts);
    return {seconds,impacts,lastTime,nextTime:next.t-last.t,upper:next.impacts-last.impacts};
  });
  pair[name]={released:r.active&&r.release,climb,offset:r.offset,first:r.firstDetachedOffset,
    speed:last.speed,priorHits:last.impacts,forecastMs,windows,engine:last.engine,
    rawSHA256:createHash('sha256').update(bytes).digest('hex')};
  pairs.set(key,pair);
}
const complete=[...pairs.values()].filter(p=>p.control&&p.pilot);
const valid=complete.filter(p=>p.control.released&&p.pilot.released&&!p.control.priorHits&&!p.pilot.priorHits);
const stats=xs=>{
  xs.sort((a,b)=>a-b);
  return xs.length?{median:xs[Math.floor(xs.length/2)],p95:xs[Math.ceil(xs.length*.95)-1],max:xs.at(-1)}:null;
};
const count=(ps,fn)=>ps.filter(fn).length;
function summarize(ps){
  return {pairs:ps.length,interventions:count(ps,p=>p.pilot.climb),
    pairedDetachDeltaM:stats(ps.map(p=>Math.abs(p.control.first-p.pilot.first))),
    detachErrorM:stats(ps.flatMap(p=>[Math.abs(p.control.first),Math.abs(p.pilot.first)])),
    forecastMs:stats(ps.map(p=>p.pilot.forecastMs)),
    windows:[.55,1].map((seconds,i)=>{
      const predicted=p=>p.common.predicted[i].margin<=1;
      const hit=(p,arm)=>p[arm].windows[i].impacts>0;
      const observed=arm=>({events:ps.reduce((n,p)=>n+p[arm].windows[i].impacts,0),
        impacted:count(ps,p=>hit(p,arm)),uncertain:count(ps,p=>p[arm].windows[i].upper>p[arm].windows[i].impacts),
        timeGap:stats(ps.map(p=>p[arm].windows[i].nextTime-p[arm].windows[i].lastTime))});
      return {seconds,control:observed('control'),pilot:observed('pilot'),
        avoided:count(ps,p=>hit(p,'control')&&!hit(p,'pilot')),
        introduced:count(ps,p=>!hit(p,'control')&&hit(p,'pilot')),
        controlFalsePositive:count(ps,p=>predicted(p)&&!hit(p,'control')),
        controlFalseNegative:count(ps,p=>!predicted(p)&&hit(p,'control'))};
    })};
}
const groups={all:summarize(valid)};
for(const [key,fn] of Object.entries({original:p=>!p.held,held:p=>p.held,
    originalCruise:p=>!p.held&&p.profile==='cruise'&&p.turn==='straight'&&p.fraction===.45,
    cruise:p=>p.profile==='cruise',boost:p=>p.profile==='boost',right:p=>p.turn==='right'})){
  groups[key]=summarize(valid.filter(p=>fn(p.common)));
}
console.log(JSON.stringify({complete:complete.length,valid:valid.length,...groups.all}));
if(out){
  assert.equal(complete.length,120);
  assert.equal(pairs.size,120);
  assert.equal(new Set(complete.map(p=>p.common.seed)).size,10);
  writeFileSync(out,JSON.stringify({build,conditions:complete.length,groups,complete},null,2)+'\n',{flag:'wx'});
}
