// Real browser input. Reposition only between legs, preserve the before,
 // failed candidates and both traces for replay, including failed runs.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {compileSemantic} from '../src/semantic.js';
import {verifySemantic,revise} from '../src/semantic-study.js';
import {acceptLeg,diagnoseLeg} from '../src/motion-feedback.js';
const [root,out]=process.argv.slice(2);
fs.mkdirSync(out);
const read=name=>JSON.parse(fs.readFileSync('examples/fusion/'+name+'/semantic.json'));
const save=(name,data)=>fs.writeFileSync(out+'/'+name+'.json',JSON.stringify(data,null,2)+'\n');
const c=read('citadel'),b=read('basin');
const hall=c.objects.filter(n=>n.kind==='hall').at(-1);
const [x,,z]=hall.position,scale=hall.scale.slice();
const geometry=d=>verifySemantic(compileSemantic(d).project);
const y=geometry(c).bindings.find(o=>o.id===hall.id).top+23;
scale[1]+=53;
const spur=geometry(b).navigation.underground[0];
const bend=b.objects.find(n=>n.kind==='bend'&&n.position[2]===0);
const bank=bend.position[0];
const runs=[
  ['hall',revise(c,hall.id,{scale}),hall.id,[x,y,z+83],[x,y,z-42]],
  ['bend',b,bend.id,[bank,81,0],[bank+39,81,0]],
  ['gallery',b,spur.id,spur.end,spur.blockedToward]
];
const site=await serve(root);
const browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
const context=await browser.newContext({viewport:{width:1100,height:720},recordVideo:{dir:out,size:{width:880,height:576}}});
const page=await context.newPage(),errors=[],video=page.video(),summary=[];
page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&!v2w.stats.lastFailure);
async function fly(label,project,from,to){
  await page.evaluate(({project,from,to})=>{
    v2w.change(project);
    v2w.pose('flight',{mode:'flight',position:from,target:to,cut:240});
  },{project,from,to});
  await ready();
  const snap=()=>page.evaluate(()=>({time:performance.now(),position:v2w.view().position,
    hits:v2w.stats.hits,stalls:v2w.stats.stalls,clearance:v2w.clearance,frames:v2w.stats.frames}));
  const rows=[await snap()];
  const reached=r=>r.position.reduce((n,v,i)=>n+(v-to[i])*(to[i]-from[i]),0)>=0;
  await page.keyboard.down('w');
  try{
    while(rows.at(-1).time-rows[0].time<5000){
      await page.waitForTimeout(12);
      const row=await snap();rows.push(row);
      if(reached(row)||row.hits>rows[0].hits)break;
    }
  }finally{await page.keyboard.up('w')}
  rows.push(await snap());
  const end=rows.at(-1);
  const result={hits:end.hits-rows[0].hits,reached:reached(end),stalls:end.stalls-rows[0].stalls,
    rebuild:await page.evaluate(()=>v2w.stats.rebuild),rows};
  save(label,result);
  await page.screenshot({path:out+'/'+label+'.jpg',quality:90});
  assert.equal(result.stalls,0);assert(end.frames>rows[0].frames);
  return result;
}
try{
  await page.goto(site.url);await ready();
  for(const [name,doc,id,from,to] of runs){
    try{
      const before=compileSemantic(doc).project;
      const first=await fly(name+'-before',before,from,to);
      assert(first.hits&&!first.reached);
      const trace={from,to,hit:first.rows.at(-1).position,impacts:first.hits};
      const start=performance.now();
      const tx=diagnoseLeg(before.sources[0].graph,trace,{scope:[id]});
      const elapsed=performance.now()-start;
      save(name+'-transaction',tx);
      assert.equal(tx.kind,name);
      const after=acceptLeg(before.sources[0].graph,tx);
      const final=await fly(name+'-after',after,from,to);
      save(name+'-project',after);
      assert(!final.hits&&final.reached);
      summary.push({name,id,first:first.hits,final:final.hits,reached:final.reached,selected:tx.selected,
        change:tx.trials[tx.selected],local:final.rebuild.local,diagnosisMs:elapsed});
    }catch(e){console.error(name,e);errors.push(name+' '+e.message)}
  }
  assert.deepEqual(errors,[]);
}finally{
  save('summary',{summary,errors});
  await context.close();await video.saveAs(out+'/legs.webm');await video.delete();
  await browser.close();site.close();
}
