// Reduce the full local replay folders into the two public, auditable tables.
// Keep controller timing separate and never count a failed launch as flight.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [dir,out]=process.argv.slice(2);
const json=f=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const save=(name,r)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(r,null,2)+'\n');
const write=(name,r)=>fs.writeFileSync(path.join(dir,'proof',name),JSON.stringify(r)+'\n');
const flight=[];
for(const id of ['contact','shaft','lateral','diagonal','turn','turn2','real-basin']){
  const f=json(id+'/'+(['contact','turn','turn2','real-basin'].includes(id)?'run':'observation')+'.json');
  write(id+'.json',f);
  const a=f.rows,end=a.at(-1);
  if(f.pass){
    assert(a.length&&a.every(r=>r.engine==='jielliuq/0.6.0'&&!r.impacts&&r.activeChunks<=41));
    if(id==='real-basin')assert.equal(f.build.project,createHash('sha256').update(fs.readFileSync('examples/fusion/basin/project.json')).digest('hex'));
  }
  flight.push({id,build:f.build,engine:f.entry?.engine,theme:f.theme??f.world,seed:f.seed,
    status:f.pass?'PASS_WITH_LIMITATIONS':'BLOCKED',errors:f.errors,seconds:end?.t,contact:f.contact,
    horizontal:end?.distance,misses:f.misses,waitSamples:a.filter(s=>s.buffering).length,
    coverageMisses:a.filter(s=>!s.coverageComplete).length,peakChunks:a.length?Math.max(...a.map(s=>s.activeChunks)):null,
    end,peakY:a.length?Math.max(...a.map(s=>s.y??s.p.y)):null,keys:f.keys});
}
save('game',flight);
const bowls=[];
for(const [folder,profile] of [['bowl-0','fixed-clock'],['bowl-1','superseded-origin'],['bowl-aligned','real-clock'],['bowl-feedback','feedback']]){
  const root=path.join(dir,folder);
  fs.mkdirSync(path.join(dir,'proof',folder),{recursive:true});
  for(const name of fs.readdirSync(root).sort()){
    const r=json(folder+'/'+name);
    if(name.endsWith('.world')){write(folder+'/'+name,r);continue}
    delete r.site;
    write(folder+'/'+name,r);
    const {rows,tail,build,...metadata}=r;
    bowls.push({...metadata,clock:profile,source:build.sourceCommit,engine:rows[0].engine,start:rows[0].t,
      firstDetachedZ:tail.find(t=>t.phase==='DETACHING')?.p.z,seconds:tail.at(-1).t-rows.at(-1).t});
  }
}
save('departures',bowls);
const trials=['a1-profile','final-profile','a1-software','final-software'].map(name=>{
  const r=json(name+'.json'),a=r.samples;
  assert(r.pass);
  const peak=k=>Math.max(...a.map(x=>x[k]));
  const median=k=>{const b=a.map(x=>x[k]).sort((x,y)=>x-y);return (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2};
  return {name,frames:[median('p50'),median('p95'),median('p99')],maxP95:peak('p95'),maxP99:peak('p99'),peakHeap:peak('heap'),
    geometry:peak('peakBytes'),hits:peak('hits'),stalls:peak('stalls'),seconds:r.verifiedSeconds,travel:r.travel,gpu:r.gpu};
});
save('paired',trials);
console.log(trials.map(r=>[r.name,r.frames,r.maxP95,r.maxP99]));
console.log(flight.map(t=>[t.id,t.status,t.waitSamples,t.coverageMisses,t.peakChunks,t.peakY]));
