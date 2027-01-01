// SPDX-License-Identifier: MIT
// Only the evaluator can see the benchmark displacement, camera rotation
// and analytic reference depth. No selection step consumes these results.
import fs from 'node:fs'
import {locateView} from '../sdk.js'
const rows=JSON.parse(fs.readFileSync(0,'utf8')).map(row=>{
  const {pairs,expectedRotation,dx,unit,...summary}=row
  const pose=locateView(pairs)
  if(pose.status!=='INFERRED'||pose.inliers.length<6){
    return {...summary,dx,status:'UNKNOWN',reason:summary.reason??pose.reason??"insufficient rigid support"}
  }
  const [x,y,z]=pose.matrix.slice(12,15)
  const cosine=expectedRotation.reduce((sum,value,i)=>sum+value*pose.matrix[4*(i%3)+Math.floor(i/3)],0)
  return {...summary,dx,anchors:pairs.length,
    positionError:Math.hypot(x-dx,y,z),
    angleErrorDeg:Math.acos(Math.min(1,Math.max(-1,(cosine-1)/2)))*180/Math.PI,
    directionErrorDeg:Math.atan2(Math.hypot(y,z),Math.sign(dx)*x)*180/Math.PI,
    oracleSimilarityError:Math.hypot(x*unit-dx,y*unit,z*unit)}
})
console.log(JSON.stringify(rows))
