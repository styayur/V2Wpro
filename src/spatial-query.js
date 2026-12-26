import {inspector} from './survey.js';
import {readProject} from './project.js';
import {verifySemantic} from './semantic-study.js';

const point=p=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<1e6);
const norm=p=>Math.hypot(...p);
const delta=(a,b)=>a.map((x,i)=>x-b[i]);

// Snapshot per revision. The procedural terrain is an open triangle soup.
// Unsigned distance is valid on either side, solid occupancy is unknown.
export function spatialQuery(input){
  let epoch=0,geometry,nav,obstacles=[];
  function replace(project){
    const p=readProject(structuredClone(project)),m=verifySemantic(p);
    if(m.failures.length)throw Error(m.failures.join(' / '));
    geometry=inspector(p);nav=m.navigation;obstacles=[];return ++epoch;
  }
  replace(input);
  function occupy(list){
    if(!Array.isArray(list)||list.length>32||new Set(list.map(o=>o?.id)).size!==list.length||
      !list.every(o=>typeof o?.id==='string'&&o.id.length>0&&o.id.length<=80&&point(o.center)&&
        Number.isFinite(o.radius)&&o.radius>0&&o.radius<=100&&Number.isFinite(o.start)&&Number.isFinite(o.end)&&o.start<o.end))
      throw RangeError('Obstacle budget');
    obstacles=structuredClone(list);
    return ++epoch;
  }
  function revision(version,t){
    if(version!==epoch)throw Error('Stale spatial revision');
    if(!Number.isFinite(t))throw RangeError('Time');
    return obstacles.filter(o=>t>=o.start&&t<o.end);
  }
  function probe(p,t,version){
    if(!point(p))throw RangeError('Position');
    const active=revision(version,t);
    const sample=x=>Math.min(geometry.distance(...x,40),...active.map(o=>norm(delta(x,o.center))-o.radius));
    const d=sample(p),g=p.map((_,k)=>{
      const offset=h=>p.map((x,i)=>i===k?x+h:x);
      return sample(offset(.1))-sample(offset(-.1));
    });
    const length=norm(g);
    return {epoch,distance:Math.max(0,d),capped:d>=40,normal:length<1e-6?null:g.map(x=>x/length),
      sign:d<0?'inside-sphere':'unknown'};
  }
  function gallery(id,t,version){
    const active=revision(version,t);
    const route=nav.underground.find(g=>g.id===id);
    if(!route)throw Error('Unknown gallery');
    const a=route.entrance,b=route.end;
    const collision=geometry.path([a,b],nav.radius);
    const v=delta(b,a),length2=norm(v)**2;
    const blocked=active.filter(o=>{
      const d=delta(o.center,a);
      const u=Math.max(0,Math.min(1,d.reduce((s,x,i)=>s+x*v[i],0)/length2));
      return norm(d.map((x,i)=>x-u*v[i]))<=o.radius+nav.radius;
    }).map(o=>o.id);
    return {epoch,id,layer:route.layer,collision,blocked,clear:collision.clear&&!blocked.length};
  }
  return {replace,occupy,probe,gallery,get epoch(){return epoch}};
}
