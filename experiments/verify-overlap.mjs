// SPDX-License-Identifier: MIT
// Verify the exact UTF-8 sequences the local exporter will write.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {depthViews,inferCoast} from '../sdk.js'

const {reference,current,registration}=JSON.parse(readFileSync(0,'utf8'))
const frame=(text,file)=>({
  packet:JSON.parse(text),
  info:{file,sha256:createHash('sha256').update(text,'utf8').digest('hex')}
})
const a=frame(reference,'reference.depth.json')
const b=frame(current,'current.depth.json')
const result={links:0,editable:0}
try{
  const doc=depthViews(a,[{...b,registration}])
  result.links=doc.measurements[1].links.length
  if(result.links)result.editable=inferCoast({doc}).evidence.components
}catch(error){
  if(!['No supported depth patch','Coast inference · no supported structures'].includes(error.message))throw error
}
console.log(JSON.stringify(result))
