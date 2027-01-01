import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {locateView,depthViews,inferCoast} from '../sdk.js';

const directory=process.argv[3];
function frame(name){
  const file=name+'.depth.json',data=fs.readFileSync(directory+'/'+file);
  return {info:{file,sha256:createHash('sha256').update(data).digest('hex')},packet:JSON.parse(data)};
}
const reference=directory&&frame('base');
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/).map(line=>{
  const {pairs,...r}=JSON.parse(line);
  const result=locateView(pairs);
  if(result.status==='INFERRED'){
    const [x,y,z]=result.matrix.slice(12,15);
    const angle=Math.acos(Math.min(1,Math.max(-1,(result.matrix[0]+result.matrix[5]+result.matrix[10]-1)/2)));
    const row={...r,anchors:pairs.length,positionError:Math.hypot(x-r.dx,y,z),angleErrorDeg:angle*180/Math.PI};
    if(directory&&r.regional){
      const registration=JSON.parse(fs.readFileSync(directory+'/'+r.case+'.pairs.json'));
      const doc=depthViews(reference,[{...frame(r.case),registration}]);
      const {evidence}=inferCoast({doc});
      row.links=doc.measurements[1].links.length;
      row.editable=evidence.components;
      row.metric=evidence.metric;
    }
    return row;
  }
  return {...r,status:'UNKNOWN',reason:r.reason??result.reason};
});
if(directory){
  for(const row of rows){
    delete row.bearing;
    delete row.reciprocal;
    delete row.supported;
  }
}
console.log(JSON.stringify({scope:'synthetic fixture, known intrinsics, true relative pose withheld during registration',rows},null,2));
