import {createAgent} from '../src/agent.js';
import {brief} from '../src/semantic.js';
const agent=createAgent(brief('Tower'),{writeIds:['n1'],budget:2});
let revision=0;
async function run(method,params={}){
  const response=await agent({version:'v2w-agent/1',revision,method,params});
  if(!response.ok)throw Error(response.error.code+' '+response.error.message);
  revision=response.revision;
  return response.result;
}
const {scale}=await run('semantic.query',{id:'n1'});
const preview=await run('world.preview',{scope:['n1'],edits:[
  {id:'n1',change:{scale:[scale[0],40,scale[2]]}}
]});
console.log(preview.event);
// Only the host opts into commit on this in-memory example.
if(preview.committable&&process.argv.includes('--commit')){
  await run('world.commit',{ticket:preview.ticket});
}else await run('world.rollback');
const {doc}=await run('revision.replay');
console.log('Revision',revision,'height',doc.objects[0].scale[1]);
