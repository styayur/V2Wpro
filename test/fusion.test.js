import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {brief,compileSemantic,solve,validateSemantic} from '../src/semantic.js';
import {analyzeFiles} from '../src/scene-input.js';
import {fuse} from '../src/fusion.js';
import {inspectFrame,photograph} from '../src/observations.js';
import {verifySemantic,revise} from '../src/semantic-study.js';
import {readProject,geometryRules} from '../src/project.js';
import {dirtyTiles,tileDigest} from '../src/incremental.js';
import {session,replay} from '../src/semantic-session.js';
import {packet} from '../src/landscape.js';
import {crossingTile} from '../stream/flight.js';

const ffmpeg=spawnSync(process.env.FFMPEG||'ffmpeg',['-version'],{windowsHide:true}).status===0;
const load=f=>JSON.parse(readFileSync('examples/fusion/'+f+'.json'));
const edge=(relation,from='n1',to='n2')=>({relation,from,to,priority:60,gap:0,source:0,strength:'hard',confidence:.9});
test('public-domain channel, floodplain negative and multimodal conflicts',{skip:!ffmpeg},()=>{
  for(const seed of [0,94031]){
    const doc=analyzeFiles(['examples/meanders.jpg','examples/fusion/basin.txt'],seed);
    const bends=doc.objects.filter(o=>o.kind==='bend');
    assert.equal(bends.length,12);
    assert.equal(doc.objects.filter(n=>n.kind==='grove').length,2);
    assert.equal(doc.objects.filter(n=>n.kind==='hall').length,2);
    assert.equal(bends.filter(n=>n.support.length===2).length,3);
    assert(bends[0].position[0]<bends.at(-1).position[0]);
    assert(bends.every((p,i)=>!i||p.position[2]>bends[i-1].position[2]));
    assert(doc.sources[0].riverSamples.every(p=>p.w>0));
    assert(doc.regions.some(r=>r.kind==='lower-gallery'));
  }
  const d=analyzeFiles(['examples/meanders.jpg']);
  assert.equal(fuse([d,d]).objects.length,14);
  const m=verifySemantic(compileSemantic(d).project);
  assert.deepEqual(m.failures,[]);
  assert(m.anchors.every(r=>r.actual&& (r.kind==='bend'?r.shore<0:r.vertices>0)));
  assert(!analyzeFiles(['examples/fusion/koyukuk.jpg']).objects.some(o=>o.kind==='bend'));
  assert.throws(()=>compileSemantic(analyzeFiles(['examples/meanders.jpg','examples/toposemantics/conflict.txt'])),/exclude/);
});
test('narrow creek follows visible water instead of adjacent tree shadows',{skip:!ffmpeg},()=>{
  const d=analyzeFiles(['examples/fusion/guntersville.jpg']);
  // Approximate hand readings from the CC0 image, in 960 x 624 pixels.
  const center=[[80,78],[178,125],[255,172],[313,218],[392,265],[470,312],[518,359],[546,406]];
  const rows=d.sources[0].riverSamples;
  assert(center.every(([x,y])=>rows.some(p=>Math.abs(p.y*624/80-y)<3&&Math.abs(p.x*960/128-x)<20)));
  const result=verifySemantic(compileSemantic(d).project);
  assert.deepEqual(result.failures,[]);
  assert(result.navigation.mainCave.points.length>4);
  assert(result.navigation.hydrology.edges.length>0);
});
test('development and independent USGS reaches track visible water across the sampling grid',{skip:!ffmpeg},()=>{
  const refs={
    deschutes:[[307],[292],[275],[269],[273,351,407],[447],[293,325,446],[283,396],[306],[350],[326],[285]],
    bend:[[347],[344],[309],[272],[244],[208],[160],[132],[106],[83],[68],[59]]
  };
  for(const [name,rows] of Object.entries(refs)){
    const d=analyzeFiles(['examples/fusion/'+name+'.jpg']);
    const samples=d.sources[0].riverSamples;
    // Hand readings at y=20,50,...350 of each 640 by 400 source.
    // A looping river can cross one scan line several times.
    assert(samples.length>=9);
    assert(samples.every(r=>rows[(r.y-4)/6].some(x=>Math.abs(r.x*5-x)<=40)));
    assert.deepEqual(verifySemantic(compileSemantic(d).project).failures,[]);
  }
});
test('unseen curved channels follow the measured sign and reverse with the image',()=>{
  for(const sign of [1,-1]){
    const rgb=new Uint8Array(128*80*3);
    for(let y=0;y<80;y++)for(let x=0;x<128;x++){
      const dx=x-64-sign*(y*.45-18+6*Math.sin(y/10));
      rgb.set(Math.abs(dx)<6?[32,127,153]:[42,132,53],(128*y+x)*3);
    }
    const d=photograph(inspectFrame(rgb),{file:'input'},19);
    const bends=d.objects.filter(n=>n.kind==='bend');
    assert.equal(bends.length,12);
    assert(sign*(bends.at(-1).position[0]-bends[0].position[0])>55);
    assert.deepEqual(verifySemantic(compileSemantic(d).project).failures,[]);
  }
});
test('distance, weighted soft preferences, cyclic and disconnected witnesses',()=>{
  const d=brief('3 towers');d.relations=[{...edge('distance'),gap:82,maxGap:94}];
  assert.equal(solve(d).doc.objects[0].position[2],25);
  d.objects[1].locked=true;d.objects[0].locked=true;
  assert.throws(()=>compileSemantic(d),/distance/);
  d.objects[0].locked=false;
  d.relations=['west','east'].map((r,i)=>({...edge(r),strength:'soft',priority:i?80:10,optimize:true,gap:20}));
  const best=solve(d);
  assert.equal(best.softPenalty,9);assert(best.doc.objects[0].position[0]>345);
  d.relations=[edge('east'),edge('east','n2','n3'),edge('east','n3','n1')];
  assert.equal(solve(d).conflicts[0].edges.length,3);
  d.relations=[edge('connects'),edge('connects','n2','n3'),edge('disconnected','n1','n3')];
  assert.throws(()=>compileSemantic(d),/connected deck path/);
  assert.throws(()=>validateSemantic({...d,relations:[edge('unsupported')]}));
  assert.throws(()=>solve(d,{signal:AbortSignal.abort()}),/abort/i);
});
test('verified vertical spans, bridge joints, failed and replayable transactions',()=>{
  for(const name of ['basin','citadel']){
    const p=readProject(load(name+'/project')),m=verifySemantic(p);
    assert.deepEqual(m.failures,[]);
    assert(m.links.every(e=>e.joints===e.count-1&&e.flight.clear));
    const rev=load(name+'/revision');
    assert.deepEqual(replay(rev).doc,p.sources[0].graph);
    assert(rev.log.some(r=>r.failures?.length));
    if(name==='basin'){
      assert(m.links[0].overWater);assert.equal(m.galleries.length,2);
      const {theme,seed}=p;
      assert.notEqual(crossingTile(theme,seed,0,0).fingerprint,crossingTile(theme,seed,0,0,false,geometryRules(p.rules)).fingerprint);
    }else{
      assert(m.bindings[5].bottom>m.bindings[4].top);
      assert(m.bindings[4].bottom>m.bindings[3].top);
      const old={...p,generator:'v2w-geography/1@0.10.0-alpha.1'};
      assert.throws(()=>readProject(old),/historical/);
    }
  }
  const original=brief('tower'),s=session(original,2);
  assert.throws(()=>s.preview({scope:['n2'],edits:[{id:'n1',change:{locked:true}}]}),/scope/);
  assert(s.preview({scope:['n1'],edits:[{id:'n1',change:{locked:true}}]}).committable);
  assert(s.apply('commit').doc.objects[0].locked);
  assert.deepEqual(s.apply('undo').doc,original);
  assert(s.apply('redo').doc.objects[0].locked);
  assert.throws(()=>s.preview({}),/Budget/);
});
test('signed cell boundary edit preserves all clean packets including colors and liquid',()=>{
  const a=brief('tower'),b=revise(a,'n1',{position:[442,0,-38]});
  const [p,q]=[a,b].map(d=>compileSemantic(d).project);
  assert.equal(readProject({...p,generator:'v2w-geography/1@0.10.0-alpha.1'}).generator,'v2w-geography/1@0.10.0-alpha.1');
  const dirty=dirtyTiles(p,q);
  assert(dirty.has('1,0')&&dirty.has('2,-1'));
  let stable=0,changed=0;
  for(let x=-3;x<=4;x++)for(let z=-3;z<=3;z++){
    const digest=t=>tileDigest(packet({...t,x,z,far:Math.max(Math.abs(x),Math.abs(z))>1,rules:geometryRules(t.rules)}));
    if(digest(p)!==digest(q)){assert(dirty.has(x+','+z));changed++}
    else if(!dirty.has(x+','+z))stable++;
  }
  assert(stable>36&&changed>=2);
  assert.equal(dirtyTiles(p,{...q,seed:9}),null);
});
