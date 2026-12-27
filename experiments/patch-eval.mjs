// Ground truth is withheld until after the generated document is on disk.
// Distinct plane coordinates in metric-room.py identify the visible face.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {extractPatches} from '../src/depth-scene.js';
const open=file=>JSON.parse(readFileSync(join(process.argv[2],file),'utf8'));
const scene=open('room.json');
const planes=[[-3,3,-1.75,-.54,.4,1.54,-.36,.21],[-1.45,1.65,.45,-.32,1.08],[9,3.7,5.1,2.8]];
function identify(tag,dx){
  const {labels,points,doc}=extractPatches(open(tag+'.depth.json'),{file:tag},8131);
  const hist=doc.objects.map(()=>new Map());
  for(let i=0;i<labels.length;i++){
    if(!labels[i])continue;
    const px=[points[3*i]+dx,-points[3*i+1],-points[3*i+2]];
    let plane,d=Infinity;
    for(let axis=0;axis<3;axis++)for(const v of planes[axis]){
      const delta=Math.abs(px[axis]-v);
      if(delta<d){plane=axis+'/'+v;d=delta}
    }
    assert.ok(d<1e-5);
    const h=hist[labels[i]-1];
    h.set(plane,(h.get(plane)??0)+1);
  }
  const byId={};
  for(const [i,h] of hist.entries()){
    const [plane,n]=[...h].sort((a,b)=>b[1]-a[1])[0];
    if(n>.90*doc.measurements[0].patches[i].count)byId[doc.objects[i].id]=plane;
  }
  return byId;
}
const ref=identify('ref',0);
const results=[['right',.48],['left',-.48],['weak',.48]].map(([tag,dx],i)=>{
  const {status,links}=scene.measurements[i+1];
  const other=identify(tag,dx);
  const classifiable=Object.values(ref).filter(x=>Object.values(other).includes(x));
  const matched=links.filter(l=>ref[l.to]&&other[l.from]===ref[l.to]);
  const wrong=links.filter(l=>ref[l.to]&&other[l.from]&&other[l.from]!==ref[l.to]);
  return {tag,dx,status,sharedFaces:[...new Set(classifiable)].length,links:links.length,correct:matched.length,
          wrong:wrong.length,unresolved:links.length-matched.length-wrong.length};
});
console.log(JSON.stringify({scope:'analytic depth, known focal, majority face >90%, reference IDs only',results},null,2));
