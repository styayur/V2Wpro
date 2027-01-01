import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeAtlas,atlasTile,atlasSurvey,reviseAtlas,makeAtlasProject,readProject,flightRegion,surveyCoast} from 'v2wpro';
import {freightPlan} from '../stream/catchment.js';
import {dirtyTiles} from '../src/incremental.js';

const develop=(a,season=.65,x=0,z=0)=>reviseAtlas(a,{kind:'style',x,z,watershed:1,radius:8,season});
function edge(t,axis,d){
  const v=t.positions,points=new Set();
  for(let i=0;i<v.length;i+=3)if(v[i+axis]===d)points.add(v[i+1]+','+v[i+2-axis]);
  return points;
}
test('cross-tile drainage preserves signed near/far sockets, advancing the season affects flow and land use',()=>{
  const a=makeAtlas('highport',8131),summer=develop(a,1),winter=develop(a,0);
  const p=atlasSurvey(summer,330,110),q=atlasSurvey(winter,330,110);
  assert(p.basin.rainfall>q.basin.rainfall);
  assert(p.basin.discharge>q.basin.discharge);
  assert(p.temperature>q.temperature);
  assert.notEqual(p.pressure,q.pressure);
  assert.notEqual(p.height,q.height);
  assert.deepEqual(atlasTile(a,9,0),atlasTile(summer,9,0));
  assert.deepEqual(atlasTile(a,1,0),atlasTile(reviseAtlas(summer,{kind:'undo'}),1,0));
  for(const x of [-3,-2,1,2]){
    const t=atlasTile(summer,x,0);
    assert(t.spans.some(s=>s.id.includes('inlandFreight')));
    assert.deepEqual(edge(t,0,220),edge(atlasTile(summer,x+1,0,true),0,0));
    assert.deepEqual(edge(t,2,220),edge(atlasTile(summer,x,1,true),2,0));
  }
  assert(atlasTile(summer,2,0).details.subterranean>0);
  const away=develop(a,.8,-40000001,40000001);
  assert.deepEqual(edge(atlasTile(away,-40000001,40000001),0,220),
    edge(atlasTile(away,-40000000,40000001,true),0,0));
});
test('edited water and roads reach the exported world while retaining static flight clearance',()=>{
  const a=makeAtlas('shipyard',8131),now=develop(a);
  const p=makeAtlasProject(a),q=makeAtlasProject(now);
  assert.notDeepEqual(flightRegion(q).bytes,flightRegion(p).bytes);
  assert.deepEqual(flightRegion(q).bytes,flightRegion(readProject(JSON.parse(JSON.stringify(q)))).bytes);
  assert(surveyCoast(q).route.clear);
  const update=reviseAtlas(now,{kind:'style',x:2,z:1,uplift:1.9,radius:1});
  const dirty=dirtyTiles(q,makeAtlasProject(update));
  assert(dirty.has('-1,1')&&!dirty.has('-5,1'));
  for(const x of [-4,-1,2,5,8]){
    if(!dirty.has(x+',1'))assert.deepEqual(atlasTile(update,x,1),atlasTile(now,x,1));
  }
});

test('freight alignment follows demand while the grade envelope holds under a steep ridge',()=>{
  const make=market=>freightPlan({x:2,X:440,Z:-220,
    sample:(u,v)=>({height:Math.abs(u-550)<30?185:10,pressure:Math.abs(v+220-market)<5?1:0,
      access:1,runoff:0,basin:{strength:1}})},()=>55);
  const a=make(77),b=make(187);
  assert.notDeepEqual(a.path,b.path);
  for(const {path,grade} of [a,b]){
    assert.equal(path[0].h,59);
    assert.equal(path.at(-1).h,59);
    for(const [i,p] of path.entries()){
      assert(grade(p.u+440,p.v-220).height<=p.h-3+1e-6);
      if(i)assert(Math.abs(p.h-path[i-1].h)<=22*.14+1e-6);
    }
  }
});
