import {BoxGeometry,Vector3} from 'three';
import {compileKineticWorld,deriveSeed,makeKineticWorld} from './kinetic-world.js';
import {checkWorld} from './compiler.js';

// Optional companion to a WorldIR 2 recipe. Keep static exports byte-identical.
export function migrationDeck(seed=8131) {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid seed');
  const recipe=makeKineticWorld('ribbon-bridge',seed,'cruise',2);
  checkWorld(recipe);
  const {surfaces,legacyColliders}=compileKineticWorld(recipe);
  const resources={},bodies=[];
  const zero=[0,0,0], ticks=7200;
  const mesh=g=>({positions:Array.from(g.attributes.position.array),indices:g.index?Array.from(g.index.array):Array.from({length:g.attributes.position.count},(_,i)=>i)});
  function put(id,render,collision,{origin=zero,linear=zero,angular=zero,obstacle=false}={}){
    resources[id+'/display']=mesh(render);
    resources[id+'/hull']=mesh(collision);
    collision.computeBoundingBox();
    const box=collision.boundingBox;
    const radius=Math.hypot(...box.min.toArray().map((x,i)=>Math.max(Math.abs(x),Math.abs(box.max.getComponent(i)))));
    const end=origin.map((p,i)=>p+linear[i]*ticks/120);
    const extent=(op,d)=>origin.map((p,i)=>op(p,end[i])+d*(radius+.00001));
    bodies.push({id,revision:2,render:id+'/display',collision:id+'/hull',obstacle,
      firstTick:0,endTick:ticks,origin,orientation:[0,0,0,1],linear,angular,acceleration:zero,
      model:[...linear,...angular].some(Boolean)?'fixed-axis':'static',
      maxSpeed:new Vector3(...linear).length()+radius*new Vector3(...angular).length()+.001,
      maxAcceleration:radius*new Vector3(...angular).lengthSq()+.001,
      bounds:[extent(Math.min,-1),extent(Math.max,1)]});
  }
  for(const s of surfaces){
    const moving=s.id==='study-deck',spinning=s.id==='runout-deck';
    const pivot=spinning?290:0;
    s.collision.translate(0,0,-pivot);
    // Flat-shaded display vertices must follow the exact contact triangles.
    put(s.id,s.collision.toNonIndexed(),s.collision,{origin:[0,0,pivot],
      linear:moving?[.65,0,0]:zero,angular:spinning?[0,.012,0]:zero});
  }
  legacyColliders.forEach(({collision},i)=>put('beacon-'+i,collision,collision,{obstacle:true}));
  const sign=deriveSeed(seed,'migration')%2?1:-1;
  const panel=new BoxGeometry(9,20,6);
  put('ferry',panel,panel,{origin:[-sign*32,6,67],linear:[sign*16,0,0],obstacle:true});
  return {schema:'v2w-rigid/1',worldId:'migration-deck',worldVersion:'1.0.1',seed,
    coordinates:'RH-Y-up-m',fixedHz:120,validUntil:ticks,
    producer:{worldIR:recipe.version,recipe:recipe.extensions.kineticRecipe,stream:'v2w-stream/1'},
    required:['triangles','fixed-axis'],spawn:{position:[0,6,-70],velocity:[0,0,68]},
    resources,bodies};
}
