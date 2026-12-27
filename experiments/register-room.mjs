import fs from 'node:fs';
import {locateView} from '../sdk.js';
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/).map(line=>{
  const {pairs,...r}=JSON.parse(line);
  const result=locateView(pairs);
  if(result.status==='INFERRED'){
    const [x,y,z]=result.matrix.slice(12,15);
    const angle=Math.acos(Math.min(1,Math.max(-1,(result.matrix[0]+result.matrix[5]+result.matrix[10]-1)/2)));
    return {...r,anchors:pairs.length,positionError:Math.hypot(x-r.dx,y,z),angleErrorDeg:angle*180/Math.PI};
  }
  return {...r,status:'UNKNOWN',reason:r.reason??result.reason};
});
console.log(JSON.stringify({scope:'synthetic fixture, known intrinsics, true relative pose withheld during registration',rows},null,2));
