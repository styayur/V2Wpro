// Summarize the raw samples from bowl-game, stream-contact and stream-pilot.
// Keep unsuccessful runs. Input is a local evidence directory, never a URL.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const [dir,out]=process.argv.slice(2);
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name)));
const rows=[];
for(const file of fs.readdirSync(path.join(dir,'bowl')).sort()){
  const {rows:trace,tail,build,errors,site,...data}=read('bowl/'+file);
  assert.equal(build.sourceCommit,'f00079fee95e728c41efec7fbfca545233f16d30');
  assert.deepEqual(errors,[]);assert(data.release&&data.active&&Math.abs(data.offset)<1);
  assert(tail.at(-1).t-trace.at(-1).t>=1);
  rows.push({...data,depart:trace.at(-1),after:tail[0]});
}
assert.equal(rows.length,60);
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'bowls.json'),JSON.stringify(rows,null,1)+'\n');
const flights=[];
for(const name of fs.readdirSync(dir).sort()){
  for(const file of ['run.json','observation.json']){
    const src=path.join(name,file);
    if(!fs.existsSync(path.join(dir,src)))continue;
    const a=read(src),last=a.rows.at(-1);
    const phases=a.rows.filter((r,i,arr)=>!i||arr[i-1].phase!==r.phase).map(r=>[r.t,r.phase]);
    const waits=a.rows.filter(r=>r.buffering).length;
    flights.push({name,build:a.build,seed:a.seed,theme:a.theme??a.world,pass:a.pass,errors:a.errors,
      input:a.keys,phases,waitSamples:waits,samples:a.rows.length,contact:a.contact,misses:a.misses,
      peakActive:a.rows.length?Math.max(...a.rows.map(r=>r.activeChunks)):null,last});
  }
}
fs.writeFileSync(path.join(out,'stream.json'),JSON.stringify(flights,null,2)+'\n');
console.log(flights.map(f=>[f.name,f.pass,f.waitSamples,f.contact??f.last?.distance]));
