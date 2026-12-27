import {brief,compileSemantic,validateSemantic} from './semantic.js';
import {searchSemantic,createVerifier} from './semantic-study.js';
import {diagnoseLeg,acceptLeg} from './motion-feedback.js';
import {session} from './semantic-session.js';
import {boundDocument} from './morph.js';

const copy=structuredClone;
const ensure=(ok,reason)=>{if(!ok)throw Error('Autogenesis · '+reason)};

// Generating a new world does not authorize later writes to it.
export function planWorld(intent,{seed=8131,budget=3}={}){
  const doc=typeof intent==='string'?brief(intent,seed):copy(validateSemantic(intent));
  const {best,history}=searchSemantic(doc,budget,{joint:true});
  const candidates=history.map(({index,score,failures,warnings,optimization})=>({
    index,score:score??null,failures,warnings:warnings??[],cost:optimization?.best.penalty??null
  }));
  return copy({format:'v2w-plan/1',intent:doc,candidates,selected:best?.index??null,
    project:best?.project??null});
}

// Event sourcing with authority outside the log. Replay re-runs verification
// and candidate selection. The history is bounded even when edits are undone.
export function createWorkshop(input,{writeIds=[]}={}){
  const initial=copy(validateSemantic(input));
  const allowed=new Set(writeIds);
  const {verify}=createVerifier();
  let doc=initial;
  const events=[],past=[],future=[];
  const snapshot=()=>copy({doc,revision:events.length,undo:past.length,redo:future.length});
  function dispatch(event,expectedRevision){
    ensure(expectedRevision===events.length,'stale revision');
    ensure(events.length<32,'history budget');
    boundDocument(event);
    ensure(JSON.stringify(event).length<=12000,'event budget');
    const {kind}=event;
    let next,decision;
    if(kind==='undo'||kind==='redo'){
      const stack=kind==='undo'?past:future;
      ensure(stack.length,'empty history');
      next=stack.at(-1);
      decision={action:kind};
    }else if(kind==='flight'){
      ensure(allowed.has(event.target),'denied');
      const tx=diagnoseLeg(doc,event.trace,{scope:[event.target],budget:event.budget??4});
      ensure(tx.doc,'no viable revision');
      next=acceptLeg(doc,tx).sources[0].graph;
      decision={cause:tx.kind,id:tx.id,selected:tx.selected,before:tx.before,trials:tx.trials};
    }else if(kind==='edit'){
      ensure(Array.isArray(event.scope)&&event.scope.every(id=>allowed.has(id)),'denied');
      const s=session(doc,1),preview=s.preview({edits:event.edits,scope:event.scope});
      ensure(preview.committable,'geometry rejected');
      next=s.apply('commit').doc;
      decision=preview.event;
    }else throw Error('Unknown event');
    const {project}=compileSemantic(next);
    const metrics=verify(project);
    ensure(!metrics.failures.length,'invalid geometry');
    if(kind==='undo'){future.push(doc);past.pop()}
    else if(kind==='redo'){past.push(doc);future.pop()}
    else {past.push(doc);future.length=0}
    doc=next;
    events.push(copy({event,decision}));
    return {...snapshot(),decision:copy(decision),project};
  }
  return Object.freeze({snapshot,dispatch,export:()=>copy({format:'v2w-workshop/1',initial,events,doc})});
}

export function restoreWorkshop(record,permissions){
  boundDocument(record);
  ensure(record.format==='v2w-workshop/1'&&Array.isArray(record.events)&&record.events.length<=32,'record');
  const workshop=createWorkshop(record.initial,permissions);
  for(const [i,row] of record.events.entries())workshop.dispatch(row.event,i);
  ensure(JSON.stringify(workshop.export())===JSON.stringify(record),'altered record');
  return workshop;
}
