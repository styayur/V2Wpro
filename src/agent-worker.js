import {parentPort,workerData} from 'node:worker_threads';
import {compileSemantic,solve} from './semantic.js';
import {verifySemantic} from './semantic-study.js';
import {session,replay} from './semantic-session.js';
import {spatialQuery} from './spatial-query.js';
import {inspector} from './survey.js';

const {method,params,record}=workerData;
const doc=record.doc;
function run(){
  if(method==='revision.replay')return {result:replay(record)};
  if(method==='constraints.validate'){
    const {failures,conflicts,warnings,softPenalty}=solve(doc);
    if(!failures.length)failures.push(...verifySemantic(compileSemantic(doc).project).failures);
    return {result:{failures,conflicts,warnings,softPenalty}};
  }
  if(method==='constraints.optimize'){
    const {doc:proposal,optimization,failures}=solve(doc,{joint:true,scope:params.scope});
    if(failures.length)throw Error(failures.join(' / '));
    const edits=proposal.objects.flatMap((o,i)=>o.position.some((v,k)=>v!==doc.objects[i].position[k])?
      [{id:o.id,change:{position:o.position}}]:[]);
    if(proposal.objects.some((o,i)=>o.lift!==doc.objects[i].lift))throw Error('Vertical changes need manual review');
    return {result:{edits,optimization}};
  }
  if(method.startsWith('world.')&&method!=='world.regenerate'){
    const s=session(record.initial,record.budget);
    for(const event of record.log){
      if(event.action==='preview')s.preview(event);
      else s.apply(event.action);
    }
    if(JSON.stringify(record)!==JSON.stringify(s.export()))throw Error('History mismatch');
    let result={};
    if(method==='world.preview'){
      const trial=s.preview(params);
      result={committable:trial.committable,event:trial.event,project:trial.project};
    }else s.apply(method.slice(6));
    const next=s.export();
    if(JSON.stringify(next).length>250000)throw Error('Revision record exceeds budget');
    return {result,record:next};
  }
  const {project}=compileSemantic(doc);
  if(method==='spatial.query'){
    const q=spatialQuery(project);
    return {result:q.probe(params.point,0,q.epoch)};
  }
  const metrics=verifySemantic(project);
  if(metrics.failures.length)throw Error(metrics.failures.join(' / '));
  if(method==='motion.diagnose'){
    if(params.from.every((v,i)=>v===params.to[i]))throw Error('Empty path');
    const path=inspector(project).path([params.from,params.to]);
    return {result:{path,mode:'static swept probe',radius:3.2}};
  }
  if(method==='navigation.inspect')return {result:metrics.navigation};
  if(method==='project.export')return {result:{project,record}};
  if(method==='world.regenerate')return {result:{project,bindings:metrics.bindings}};
  throw Error('Unsupported operation');
}
try{parentPort.postMessage(run())}
catch(error){parentPort.postMessage({failure:error.message.slice(0,256)})}
