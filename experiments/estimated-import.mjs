// SPDX-License-Identifier: MIT
// Model outputs stay on the runner. Only aggregate counts reach the report.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {depthViews,inferCoast} from '../sdk.js'

const {reference,current,pairs}=JSON.parse(fs.readFileSync(0,'utf8'))
const frame=(packet,file)=>({packet,info:{file,sha256:createHash('sha256').update(JSON.stringify(packet)).digest('hex')}})
const a=frame(reference,'reference.depth.json'),b=frame(current,'current.depth.json')
const registration={status:'INFERRED',metric:'UNKNOWN',reference:a.info.sha256,current:b.info.sha256,pairs}
let result={links:0,editable:0}
try{
  const doc=depthViews(a,[{...b,registration}])
  result.links=doc.measurements[1].links.length
  if(result.links)result.editable=inferCoast({doc}).evidence.components
}catch{
  result.reason='patch extraction or projection rejected'
}
console.log(JSON.stringify(result))
