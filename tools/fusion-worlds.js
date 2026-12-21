import fs from 'node:fs';
import assert from 'node:assert/strict';
import {analyzeFiles} from '../src/scene-input.js';
import {compileSemantic} from '../src/semantic.js';
import {session,replay} from '../src/semantic-session.js';
import {verifySemantic} from '../src/semantic-study.js';
import {geometryRules} from '../src/project.js';
import {basin} from '../stream/index.js';

for(const name of ['basin','citadel']){
  const valley=name==='basin',dir='examples/fusion/'+name;
  const d=analyzeFiles([...(valley?['examples/meanders.jpg']:[]),dir+'.txt']);
  const origin=d.sources.push({file:name+' layout',kind:'human',analyzer:'authored/1'})-1;
  const halls=d.objects.filter(n=>n.kind==='hall');
  const edge=(a,b,relation,gap=0)=>d.relations.push({from:a.id,to:b.id,relation,gap,source:origin,
    strength:'hard',priority:95,confidence:1});
  if(valley){
    const [left,right]=halls;
    left.position=[-145,0,-100];right.position=[355,0,-80];
    const bank=d.relations.find(e=>e.from===right.id&&e.relation==='west');
    bank.relation='east';bank.source=origin;
    edge(left,right,'crosses',14);
  }else{
    for(const [i,o] of halls.entries()){
      o.position=[i%2?465:350,0,-205+i*83];
      o.scale=[30+i*3,34+i*6,26];
    }
    edge(halls[1],halls[0],'above',10);
    edge(halls[2],halls[1],'above',8);
    d.regions.push({id:'ward',kind:'terraces',members:halls.map(o=>o.id),
      strength:'hard',min:[310,0,-260],max:[540,330,260]});
  }
  // Deliberately keep one hazardous arterial placement as an auditable
  // proposal. Use the measured failing anchor to scope the second edit.
  const s=session(d,8),target=halls.at(-1);
  const propose=z=>s.preview({scope:halls.map(o=>o.id),edits:[{id:target.id,change:{position:[target.position[0],0,z]}}]});
  const first=propose(110);
  assert(!first.committable&&first.metrics.failures.includes(target.id+' arterial'));
  let fixed;
  for(const z of valley?[-80,-150,0,48,180,-240,232]:[44,18,200]){
    fixed=propose(z);
    if(fixed.committable)break;
    console.log('Rejected',z,fixed.metrics.failures,fixed.metrics.links.map(l=>l.flight.tightest));
  }
  console.log(name,first.metrics.failures,fixed.metrics.failures);
  assert(fixed.committable);
  s.apply('commit');
  const record=s.export(),{doc}=replay(JSON.parse(JSON.stringify(record)));
  const {project}=compileSemantic(doc),metrics=verifySemantic(project);
  assert.deepEqual(metrics.failures,[]);
  project.name=valley?'Confluence Basin · 汇流盆地':'Stratified Citadel · 层城';
  project.view={mode:'orbit',position:valley?[475,405,372]:[645,333,292],
    target:valley?[116,81,-65]:[395,150,-70],cut:240};
  const b=basin(project.theme,project.seed,geometryRules(project.rules));
  if(valley){
    const mouth=110-345;
    const tributary=Array.from({length:26},(_,i)=>b.branch(110,mouth,-1,i*10));
    assert.equal(tributary[0].x,b.bank(110,mouth));
    metrics.navigation.tributary={mouth,points:tributary,origin:'procedural'};
  }
  fs.mkdirSync(dir,{recursive:true});
  for(const [file,value] of Object.entries({project,semantic:doc,revision:record,metrics,navigation:metrics.navigation}))
    fs.writeFileSync(dir+'/'+file+'.json',JSON.stringify(value,null,2)+'\n');
}
