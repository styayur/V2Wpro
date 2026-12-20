import test from 'node:test';
import assert from 'node:assert/strict';
import {geoThemes,themes} from '../stream/index.js';
import {crossingTile,tileSignature} from '../stream/flight.js';
import {readProject,makeProject} from '../src/project.js';
import {makeKineticWorld,compileKineticWorld} from '../src/kinetic-world.js';
import {inspectKineticWorld,createKineticIndex,neutralProjection} from '../src/motion-analysis.js';
import observations from '../evidence/integration/bowls.json' with {type:'json'};

test('0.9.0 projects retain only their actual producing identity',()=>{
  for(const theme of [...themes,...geoThemes]){
    const p=makeProject(theme,66107);
    p.generator=p.generator.split('@')[0]+'@0.9.0';
    assert.deepEqual(readProject(p),p);
    assert.throws(()=>readProject({...p,generator:'v2w-crossing/1@0.9.0'}));
  }
});

test('signed crossing joints, packet mismatch and far ownership',()=>{
  for(const theme of geoThemes)for(const seed of [8131,66107]){
    const seam=(z,local,far)=>{
      const t=crossingTile(theme,seed,0,z,far);
      assert.equal(t.fingerprint,tileSignature(seed,0,z,t.positions));
      const span=t.spans.find(s=>s.id.endsWith('.crossing.0'));
      const points=new Set();
      for(let i=span.first*3;i<span.end*3;i+=3){
        if(t.positions[i+2]===local)points.add(t.positions[i]+','+t.positions[i+1]);
      }
      assert.equal(points.size,6);
      t.positions[1]+=1;
      assert.notEqual(t.fingerprint,tileSignature(seed,0,z,t.positions));
      return points;
    };
    assert.deepEqual(seam(-1,220,false),seam(0,0,false));
    assert.deepEqual(seam(0,220,true),seam(1,0,false));
  }
});

test('one second tangent screen flags every observed bowl impact without changing old geometry',()=>{
  const grouped=new Map();
  assert.equal(observations.length,60);
  for(const row of observations){
    const {seed,profile,relief,fraction,measured,id}=row;
    if(!grouped.has(id)){
      const w=makeKineticWorld('bowl',seed,profile,2);
      w.extensions.kineticRecipe.relief=relief;
      const c=compileKineticWorld(w),index=createKineticIndex(c);
      const {samples}=inspectKineticWorld(c,index).edges.find(e=>e.id==='study');
      grouped.set(id,{c,index,samples});
    }
    const {c,index,samples}=grouped.get(id);
    const forecast=neutralProjection(samples,fraction,index,c.profile);
    assert.deepEqual(forecast,row.predicted);
    assert(row.active&&row.release&&Math.abs(row.offset)<1);
    if(measured[1].impacts)assert.equal(forecast[1].reason,'hull-intersection');
    assert.equal(measured[1].impacts,Number(profile==='cruise'&&relief===1&&fraction===.45));
  }
});
