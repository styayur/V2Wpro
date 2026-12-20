import {makeKineticWorld,compileKineticWorld} from '../src/kinetic-world.js';
import {inspectKineticWorld,createKineticIndex,neutralProjection} from '../src/motion-analysis.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const rows=[];
for(const seed of [79757,140053,160481,170003,180043,247071,935507])for(const profile of ['cruise','boost'])for(const relief of [1,.4]){
  const world=makeKineticWorld('bowl',seed,profile,2);
  world.extensions.kineticRecipe.relief=relief;
  const c=compileKineticWorld(world),index=createKineticIndex(c);
  const report=inspectKineticWorld(c,index);
  for(const edge of report.edges)for(const launch of edge.launches){
    const horizons=neutralProjection(edge.samples,launch.fraction,index,c.profile);
    assert.ok(horizons[0].margin>=horizons[1].margin);
    rows.push({seed,profile,relief,edge:edge.id,module:edge.module,fraction:launch.fraction,speed:launch.speed,horizons});
  }
}
fs.writeFileSync(process.argv[2],JSON.stringify({model:'constant-speed tangent, hull margin in metres',game:false,rows},null,2)+'\n');
for(const profile of ['cruise','boost'])for(const relief of [1,.4]){
  const cohort=rows.filter(r=>r.edge==='study'&&r.profile===profile&&r.relief===relief);
  console.log(profile,relief,cohort.length,'hull contacts at 0.55 / 1 s',...[0,1].map(i=>cohort.filter(r=>r.horizons[i].reason).length));
}
