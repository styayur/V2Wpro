// Real keyboard motion in the V2Wpro editor. No simulation clock or
// teleport between samples of either leg. Same starting pose on both legs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from '../src/server.js';
import {compileSemantic} from '../src/semantic.js';
import {session,replay} from '../src/semantic-session.js';
import {verifySemantic,revise} from '../src/semantic-study.js';
import {inspector} from '../src/survey.js';

const [root,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const write=(k,data)=>fs.writeFileSync(path.join(out,k+'.json'),JSON.stringify(data,null,2)+'\n');
const input=JSON.parse(fs.readFileSync('examples/fusion/citadel/semantic.json'));
const target=input.objects.filter(n=>n.kind==='hall').at(-1);
const expected=compileSemantic(input).project;
const roof=verifySemantic(expected).bindings.find(b=>b.id===target.id).top;
const {id,scale,position:[x,,z]}=target,y=roof+23;
const draft=revise(input,id,{scale:[scale[0],scale[1]+53,scale[2]]});
const trial=compileSemantic(draft).project;
write('before',trial);
const editor=session(draft,2);
const site=await serve(root),browser=await chromium.launch({channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
const context=await browser.newContext({viewport:{width:1100,height:720},recordVideo:{dir:out,size:{width:880,height:576}}});
const page=await context.newPage(),video=page.video();
const result={subject:id,errors:[],clock:'browser',pose:{mode:'flight',position:[x,y,z+83],target:[x,y,z-42],cut:240}};
page.on('pageerror',e=>result.errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.v2w?.stats.tiles===81&&v2w.stats.near===9&&!v2w.stats.pending&&!v2w.stats.lastFailure);
const click=id=>page.click('#'+id);
const leg=async (key,p)=>{
  const planned=inspector(p).path([result.pose.position,result.pose.target]);
  await page.evaluate(pose=>v2w.pose('flight',pose),result.pose);await ready();
  const snap=()=>page.evaluate(()=>{
    const {hits,stalls,frames,loaded}=v2w.stats;
    return {t:performance.now(),position:v2w.view().position,hits,stalls,frames,loaded,clearance:v2w.clearance};
  });
  const rows=[await snap()];
  await page.keyboard.down('w');
  try{
    while(rows.at(-1).t-rows[0].t<2600){
      await page.waitForTimeout(45);
      const row=await snap();rows.push(row);
      if(row.position[2]<=result.pose.target[2]||row.hits>rows[0].hits)break;
    }
  }finally{await page.keyboard.up('w')}
  const end=rows.at(-1),hits=end.hits-rows[0].hits;
  result[key]={planned,rows,hits,stalls:end.stalls-rows[0].stalls,reached:end.position[2]<=result.pose.target[2]};
  write('flight',result);
  await page.screenshot({path:path.join(out,key+'.jpg'),quality:92});
  assert(end.frames>rows[0].frames&&end.stalls===rows[0].stalls);
  return result[key];
};
try{
  await page.goto(site.url);await ready();await click('browse');await click('import');
  await page.setInputFiles('#menu input[type=file]',path.join(out,'before.json'));
  await page.waitForFunction(()=>v2w.project.theme==='estuary');await ready();
  const initial=await leg('blocked',trial);
  assert(initial.hits&&!initial.planned.clear&&!initial.reached);
  const hit=initial.rows.at(-1).position;
  const candidates=verifySemantic(trial).bindings.filter(b=>hit[0]>b.minX&&hit[0]<b.maxX&&hit[1]>b.bottom&&hit[1]<b.top&&
    hit[2]>b.minZ-10&&hit[2]<b.maxZ+10);
  assert.deepEqual(candidates.map(o=>o.id),[id]);
  const patch=editor.preview({scope:[id],edits:[{id,change:{scale}}]});
  assert(patch.committable);editor.apply('commit');const log=editor.export();
  assert.deepEqual(replay(log).doc,input);write('correction',log);
  await click('actions');await click('genesis');await click('edit-semantic');
  await page.selectOption('#semantic-object',id);await page.fill('#semantic-h',String(scale[1]));
  await page.locator('#semantic-h').blur();await click('semantic-compile');
  await page.waitForSelector('#save-genesis');await ready();
  result.edit=await page.evaluate(()=>v2w.stats.rebuild);
  assert(result.edit.local);
  for(let i=0;i<6&&await page.isVisible('#menu');i++)await page.keyboard.press('Escape');
  assert(!await page.isVisible('#menu'));
  await page.locator('canvas').first().focus();
  const actual=await page.evaluate(()=>v2w.project);
  assert.deepEqual(actual.rules,expected.rules);write('after',actual);
  const fixed=await leg('clear',actual);
  assert(fixed.planned.clear&&fixed.reached&&!fixed.hits);
  assert.deepEqual(result.errors,[]);result.pass=true;
}catch(e){result.errors.push(e.message);throw e}
finally{
  write('flight',result);await context.close();await video.saveAs(path.join(out,'feedback.webm'));await video.delete();
  await browser.close();site.close();
}
