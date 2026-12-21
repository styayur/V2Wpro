import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {brief,compileSemantic} from '../src/semantic.js';
import {verifySemantic} from '../src/semantic-study.js';
import {analyzeFiles} from '../src/scene-input.js';
import {session,replay} from '../src/semantic-session.js';

const cloud=JSON.parse(fs.readFileSync('evidence/spatial/stereo.json'));
assert.equal(cloud.sha256,createHash('sha256').update(fs.readFileSync('examples/spatial/yellowstone.jpg')).digest('hex'));
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
function falls(){
  const d=brief('Steep cliffs, dense forest, river and two-level branch caves. Two towers on the east bank.');
  const image=d.sources.push({kind:'image',file:cloud.source,sha256:cloud.sha256,analyzer:'stereo/experimental'})-1;
  const center=median(cloud.xyz.map(p=>p[2]));
  // Artistic mapping from normalized stereo coordinates. Bin only the flanks,
  // leaving a gap for the designed stream. Depth is relative, never metres.
  for(const side of [-1,1])for(let j=0;j<3;j++){
    const group=cloud.xyz.filter(([x,y])=>x*side>5&&x*side<19&&y>=j*11-12&&y<j*11-1);
    assert(group.length>=5);
    const [x,y,z]=[0,1,2].map(k=>median(group.map(p=>p[k])));
    const id='shelf'+d.objects.length;
    d.objects.push({id,kind:'rock',subtype:'outcrop',position:[110+x*11,0,(j-1)*115+(z-center)*5],
      scale:[Math.min(90,32+Math.abs(x)*3),Math.max(14,Math.min(120,60-y*2)),48+group.length%40],yaw:(z-center)*.12,shape:'hull',
      material:null,locked:false,motion:null,source:image,evidence:'stereo flank median',confidence:.45,
      origin:'inferred',unknown:['scale','classification']});
    d.measurements.push({id,source:image,median:[x,y,z],support:group.length,units:'baseline',metricScale:null});
  }
  d.intent.discharge=1.24;
  return d;
}
function terraces(){
  const d=analyzeFiles(['examples/fusion/bend.jpg']);
  const source=d.sources.push({kind:'human',file:'Double viaduct and terraced quays'})-1;
  const link=(from,to,relation,gap)=>d.relations.push({from,to,relation,gap,source,strength:'hard',priority:90,confidence:1});
  d.theme='estuary';
  d.intent.settlement=.8;
  for(const [i,[x,z]] of [[-245,-180],[460,-190],[-190,50],[410,42]].entries()){
    const id='quay'+i;
    d.objects.push({id,kind:'hall',subtype:'quay',position:[x,0,z],scale:[42,25+i*6,32],yaw:0,
      source,evidence:'authored landing',confidence:1,origin:'specified',unknown:[],shape:'box',locked:false,material:null,motion:null});
  }
  link('quay0','quay1','crosses',14);link('quay2','quay3','crosses',12);
  link('quay0','quay2','connects',8);link('quay1','quay3','connects',8);
  link('quay2','quay0','above',8);link('quay3','quay1','above',6);
  return d;
}
for(const [key,name,build] of [['falls','Parallax Gorge · 视差峡谷',falls],['quays','Twin Crossings · 双桥台城',terraces]]){
  const d=build(),dir='examples/spatial/'+key;
  const halls=d.objects.filter(o=>o.kind==='hall'),target=halls.at(-1);
  const s=session(d,8);

  for(const z of [110,target.position[2],-42,24,-240,210,315]){
    const trial=s.preview({scope:halls.map(o=>o.id),edits:[{id:target.id,change:{position:[target.position[0],0,z]}}]});

    console.log(key,z,trial.event.failures);
    if(z===110)assert(!trial.committable);
    if(trial.committable){s.apply('commit');break}
  }
  const record=s.export();
  assert.equal(record.log.at(-1).action,'commit');
  const {doc}=replay(record),{project}=compileSemantic(doc);
  const metrics=verifySemantic(project);
  assert.deepEqual(metrics.failures,[]);
  project.view={mode:'orbit',position:key==='falls'?[460,390,390]:[525,425,480],target:[108,115,-73],cut:260};
  project.name=name;
  fs.mkdirSync(dir,{recursive:true});
  for(const [k,v] of Object.entries({project,semantic:doc,revision:record,metrics,navigation:metrics.navigation}))
    fs.writeFileSync(dir+'/'+k+'.json',JSON.stringify(v,null,2)+'\n');
}
