import Ajv from 'ajv';
import graphSchema from '../schema/scene-graph-1.json' with {type:'json'};
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geoThemes,geoRules,geography,basin,watershed,network,stage,geoEntry,themes} from '../stream/index.js';
import {readProject,makeProject,geometryRules} from '../src/project.js';
import {packet,exportTiles} from '../src/landscape.js';
import {inspector,cavePath,iterate} from '../src/survey.js';
import {movingRegion,consumeRegion} from '../src/moving-region.js';
import {analyzeFile} from '../src/scene-input.js';
import {addBrief,scene,readScene,compileScene,glbSolids} from '../src/scene.js';
import {addFilm,observe} from '../src/vision.js';

for(const theme of geoThemes){
  test(theme+' · saved rules, cross-resolution terrain and signed seams',()=>{
    const project=makeProject(theme,8131);
    assert.deepEqual(readProject(structuredClone(project)),project);
    const r=geometryRules(project.rules);
    for(const [x,z] of [[-1,-1],[0,0],[9,-17],[-36523,8924]]){
      const near=packet({theme,seed:8131,x,z,far:false,rules:r});
      const far=geography(theme,8131,x,z,r,true);
      assert.deepEqual(near,geography(theme,8131,x,z,r));
      assert.deepEqual(near.liquid,far.liquid);
      assert.ok(near.positions.every(Number.isFinite)&&near.colors.every(Number.isFinite));
      assert.equal(near.positions.length,near.colors.length);
      const surface=t=>t.positions.slice(0,t.spans[0].end*3);
      assert.deepEqual(surface(far),surface(near));
      const edge=(tile,axis,value)=>{
        const points=new Set(),p=surface(tile);
        for(let i=0;i<p.length;i+=3)if(p[i+axis]===value)points.add([p[i+2-axis],p[i+1]].join(','));
        return points;
      };
      for(const axis of [0,2]){
        const next=geography(theme,8131,x+Number(!axis),z+Number(!!axis),r,true);
        assert.deepEqual(edge(near,axis,220),edge(next,axis,0));
      }
    }
    assert.throws(()=>geography(theme,1,1e9,0,{}));
    assert.throws(()=>geoRules(theme,{forest:2}));
    assert.throws(()=>geoRules(theme,{relief:NaN}));
    assert.throws(()=>geoRules(theme,{plan:Array(41).fill({})}));
    assert.throws(()=>readProject({...project,generator:'v2w-stream/1@0.8.1'}));
  });

  test(theme+' · runoff conservation, downstream stages, submerged beds',()=>{
    for(const seed of [0,66107,8131,4294967295]){
      const d=watershed(theme,seed,{},110,110,13);
      assert.equal(Object.values(d.areas).reduce((a,b)=>a+b),d.total);
      assert.ok(d.areas.channel>0);
      d.cells.forEach((c,i)=>{
        if(c.outlet)return;
        assert.ok(c.next>=0&&d.cells[c.next].filled<=c.filled);
        let k=i,t=0;
        while(d.cells[k].next>=0){k=d.cells[k].next;assert.ok(++t<d.cells.length)}
      });
      const net=network(theme,seed,{}),b=basin(theme,seed,{});
      const nodes=new Map(net.nodes.map(n=>[n.id,n]));
      assert.equal(net.edges.length,net.nodes.length-1);
      for(const e of net.edges)assert.ok(nodes.get(e.from).level>=nodes.get(e.to).level);
      for(const p of net.nodes){
        const a=b.sample(p.x,p.z);
        assert.ok(a.h<a.flow.level,[seed,p.id,a.flow.shore].join('/'));
      }
      for(let z=-4000;z<4000;z+=10)assert.ok(stage(z)>=stage(z+10));
      assert.equal(stage(-390),stage(-371));
    }
    assert.throws(()=>watershed(theme,0,{},0,0,300));
  });
  test(theme+' · two shafts, two galleries, return path and physical GLB',()=>{
    for(const seed of [8131,66107,24757]){
      const project=makeProject(theme,seed),v=inspector(project);
      const leg=v.path(cavePath(v.model));
      assert.ok(leg.metres>1100&&leg.clear,JSON.stringify(leg));
      assert.ok(v.path([geoEntry(theme),[110,geoEntry(theme)[1],-125]]).clear);
      const t=v.tile(0,0);
      const glb=exportTiles([t],project),n=new DataView(glb.buffer).getUint32(12,true);
      const g=JSON.parse(new TextDecoder().decode(glb.slice(20,20+n)));
      assert.equal(g.accessors[g.meshes[0].primitives[0].attributes.POSITION].count,t.positions.length/3);
      assert.deepEqual(g.scenes[0].extras.flightEntry.position,geoEntry(theme));
      assert.ok(t.liquid.length>0);
    }
  });
}
test('Copper Quays · highway through tunnel and bridge, frontage, ground support',()=>{
  for(const seed of [0,8131,65537]){
    const v=inspector(makeProject('estuary',seed)),b=v.model;
    const path=Array.from({length:185},(_,i)=>{const x=10*i-810;return [x,b.district(x,110).grade+6,110]});
    const ride=v.path(path,3);
    assert.ok(ride.clear,JSON.stringify(ride));
    let buildings=0;
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const tile=v.tile(i,j);
      for(const a of tile.lots){
        buildings++;
        const p=b.sample(a.x,a.z);
        assert.ok(p.flow.shore>30&&p.city.road>15);
        assert.ok(a.y-3<=p.h&&p.h<a.y+2,JSON.stringify(a));
        assert.ok(p.city.road<26||a.zone==='landmark');
      }
    }
    assert.ok(buildings>40);
  }
});
test('GLB hierarchy, real positions and parser budgets',()=>{
  const input=readFileSync('examples/district.glb'),parts=glbSolids(input);
  assert.equal(parts.length,95);
  assert.deepEqual(parts[0].size,[55,105,240]);
  assert.throws(()=>glbSolids(input.subarray(0,24)));
  const n=input.readUInt32LE(12);
  const edit=fn=>{
    const doc=JSON.parse(input.toString('utf8',20,20+n));fn(doc);
    const data=Buffer.from(JSON.stringify(doc)),len=Math.ceil(data.length/4)*4;
    const out=Buffer.concat([input.subarray(0,20),data,Buffer.alloc(len-data.length,32),input.subarray(20+n)]);
    out.writeUInt32LE(out.length,8);out.writeUInt32LE(len,12);return out;
  };
  const hierarchy=glbSolids(edit(g=>{g.nodes.push({translation:[30,0,0],children:[0]});g.scenes[0].nodes=[95]}));
  assert.deepEqual(hierarchy[0].center,[30,52.5,-120]);
  assert.deepEqual(hierarchy[0].path,[95,0]);
  for(const change of [g=>g.nodes[0].children=[0],g=>g.buffers[0].uri='file:///local',g=>g.accessors[0].count=2e9,
    g=>g.bufferViews[0].byteStride=2,g=>g.nodes[0].translation=[1e20,0,0]])assert.throws(()=>glbSolids(edit(change)));
});

test('Three references compile actual anchors, not just a theme',()=>{
  for(const [file,kind] of [['meanders.jpg','bend'],['reference.mp4','waypoint'],['district.glb','hall']]){
    const g=analyzeFile('examples/'+file);
    const q=compileScene(g);
    const validate=new Ajv().compile(graphSchema);
    assert.equal(validate(g),true,JSON.stringify(validate.errors));
    assert.equal(g.nodes[0].kind,kind);assert.ok(g.edges.length>=5);
    assert.equal(q.rules.plan.length,g.nodes.length);
    assert.deepEqual(readProject(q),q);
    const {best,history}=iterate(g,2);
    assert.ok(best,JSON.stringify(history.map(h=>h.metrics?.failures??h.failures)));
    assert.ok(best.metrics.anchors.every(a=>a.actual));
    if(kind==='waypoint'){
      assert.equal(g.sources[0].direction,'expanding');
      assert.ok(best.metrics.transit.clear&&g.shots[0].matches.length>2);
    }
  }
});
test('Text constraints, invalid graph and rejected iteration',()=>{
  const g=addBrief(scene(),'3 towers west of the river');
  const p=compileScene(g);
  assert.equal(p.rules.plan.filter(a=>a.kind==='hall').length,3);
  assert.ok(p.rules.plan.at(-1).x<110);
  assert.throws(()=>iterate(g,100));
  assert.throws(()=>readScene({...g,version:'unknown'}));
  assert.throws(()=>readScene({...g,nodes:[...g.nodes,g.nodes[0]]}));
  assert.throws(()=>readScene({...g,sources:[]}));
  assert.throws(()=>readScene({...g,edges:[{from:'unknown',to:'n1'}]}));
  g.nodes.at(-1).position[0]=380;
  assert.throws(()=>compileScene(g),/west/);
  const rejected=iterate(g,2);
  assert.equal(rejected.best,undefined);
  assert.equal(rejected.history.length,2);
  assert.throws(()=>observe(new Uint8Array(60)));
  assert.throws(()=>addFilm(scene(),[],{}));
  const frame={hist:[1,1],blobs:[{cls:1,x:10,y:18,w:52}]};
  assert.throws(()=>addFilm(scene(),Array.from({length:8},(_,seconds)=>({...frame,seconds})),{file:'flat'}),/perspective/);
});
test('Static identities and isolated motion regional binding',()=>{
  for(const version of ['0.8.0','0.8.1']){
    const p=makeProject(themes[0],24757);p.generator='v2w-stream/1@'+version;
    assert.deepEqual(readProject(p),p);
  }
  const {region}=movingRegion();
  assert.deepEqual(region,JSON.parse(readFileSync('contracts/rigid-region-experimental.json','utf8')));
  assert.equal(consumeRegion(region,120).offset.x,8);
  assert.throws(()=>consumeRegion(region,240));
  assert.throws(()=>consumeRegion({...region,surface:{...region.surface,revision:2}}));
  assert.throws(()=>consumeRegion({...region,collision:{...region.collision,sha256:'x'}}));
});
