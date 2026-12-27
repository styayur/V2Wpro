import {Worker} from 'node:worker_threads';
import Ajv from 'ajv';
import schema from '../schema/agent-1.json' with {type:'json'};
import response from '../schema/agent-response-1.json' with {type:'json'};
import {boundDocument} from './morph.js';
import {session} from './semantic-session.js';

const validator=new Ajv({strict:false});
const valid=validator.compile(schema),validOutput=validator.compile(response);
const version='v2w-agent/1';
const writing=new Set(['world.preview','world.commit','world.rollback','world.undo','world.redo']);
function execute(data,ms,signal){
  return new Promise(resolve=>{
    const worker=new Worker(new URL('./agent-worker.js',import.meta.url),{
      workerData:data,execArgv:[],resourceLimits:{maxOldGenerationSizeMb:256,stackSizeMb:4}});
    const stop=()=>finish({code:'CANCELLED'});
    const timer=setTimeout(()=>finish({code:'TIMEOUT'}),ms);
    let done=false;
    function finish(value){
      if(done)return;
      done=true;clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
      worker.terminate().catch(()=>{});
      resolve(value);
    }
    worker.once('message',finish);
    worker.once('error',()=>finish({code:'INTERNAL'}));
    worker.once('exit',()=>finish({code:'INTERNAL'}));
    signal?.addEventListener('abort',stop,{once:true});
    if(signal?.aborted)stop();
  });
}

// Permissions come exclusively from the host. Media bytes, evidence text and
// request fields cannot grant access to the host filesystem or change scope.
export function createAgent(input,{writeIds=[],budget=6,timeoutMs=5000,maxCalls=64}={}){
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000||
     !Number.isInteger(maxCalls)||maxCalls<1||maxCalls>512||!Array.isArray(writeIds))throw RangeError('Host budget');
  let record=session(input,budget).export(),revision=0,ticket=null,busy=false,remaining=budget,calls=0;
  const allowed=new Set(writeIds);
  if(writeIds.some(id=>!record.initial.objects.some(o=>o.id===id&&!o.locked)))throw Error('Invalid authority');
  return async function request(message,{signal}={}){
    const error=(code,message=code)=>({version,revision,ok:false,error:{code,message}});
    if(busy)return error('STALE');
    if(++calls>maxCalls)return error('LIMIT');
    if(signal?.aborted)return error('CANCELLED');
    try{
      boundDocument(message);
      if(JSON.stringify(message).length>16000||!valid(message))return error('INVALID');
    }catch{return error('INVALID')}
    if(message.revision!==revision)return error('STALE');
    const {method,params}=message;
    if(writing.has(method)&&!allowed.size)return error('DENIED');
    if(method==='world.commit'&&ticket!==params.ticket)return error('STALE');
    if(method==='world.preview'){
      ticket=null;
      if(!params.scope.every(id=>allowed.has(id))||!params.edits.every(e=>params.scope.includes(e.id)))return error('DENIED');
      if(remaining<=0)return error('LIMIT');
      remaining--;
    }
    busy=true;
    try{
      let result,next;
      if(method==='world.inspect')result={remaining,objects:record.doc.objects.map(o=>o.id),ticket};
      else if(method==='semantic.query')result=record.doc.objects.find(o=>o.id===params.id);
      else if(method==='evidence.inspect')result=record.doc.sources[params.index];
      else{
        const reply=await execute({method,params,record},timeoutMs,signal);
        if(reply.code)return error(reply.code);
        if(reply.failure)return error('CONFLICT',reply.failure);
        result=reply.result;next=reply.record;
      }
      if(!result)return error('INVALID');
      // Cancelled and timed-out Workers can spend quota without producing a revision.
      if(method==='revision.replay')result={...result,historyRemaining:result.remaining,remaining};
      if(next&&method==='world.preview'&&result.committable)result.ticket=revision+1;
      const answer={version,ok:true,revision:revision+Number(!!next),result};
      if(!validOutput(answer))return error('INTERNAL');
      if(next){
        record=next;revision++;
        ticket=result.ticket??null;
      }
      return structuredClone(answer);
    }catch{return error('INTERNAL')}
    finally{busy=false}
  };
}
