import {validateSemantic,compileSemantic,solve} from './semantic.js';
import {createVerifier,revise} from './semantic-study.js';
import {dirtyTiles} from './incremental.js';
import {boundDocument} from './morph.js';

// Explicit edit scope includes every affected endpoint and every object moved
// by the solver. Failed previews cannot replace a committable plan.
export function session(input,budget=6){
  if(!Number.isInteger(budget)||budget<1||budget>8)throw Error('Budget 1–8');
  const initial=structuredClone(validateSemantic(input));
  let doc=initial,pending,remaining=budget;
  const {verify:verifySemantic}=createVerifier();
  const past=[],future=[],log=[];
  function snapshot(){
    return structuredClone({doc,remaining,budget,log,conflicts:solve(doc).conflicts});
  }
  function preview({scope,edits},signal){
    // This transaction is synchronous. Check cancellation before changing the
    // pending plan or history so replay never needs an external AbortSignal.
    signal?.throwIfAborted();
    if(!remaining||log.length>=56)throw Error('Budget exhausted');
    boundDocument({scope,edits});
    if(!Array.isArray(scope)||!scope.length||scope.length>40||!Array.isArray(edits)||
      !edits.length||edits.length>32||JSON.stringify({scope,edits}).length>12000)throw Error('Edit budget');
    const event=structuredClone({action:'preview',scope,edits});
    signal?.throwIfAborted();
    pending=null;
    remaining--;
    log.push(event);
    try{
      if(!scope.every(id=>doc.objects.some(o=>o.id===id)))throw Error('Unknown scope');
      let d=structuredClone(doc);
      const check=id=>{if(!scope.includes(id))throw Error('Out of scope '+id)};
      for(const edit of edits){
        if(Object.hasOwn(edit,'index')){
          if(!Number.isInteger(edit.index)||!d.relations[edit.index]||
            Object.keys(edit.change).some(k=>!['relation','strength','gap','maxGap','priority'].includes(k)))throw Error('Relation edit');
          const e=d.relations[edit.index];check(e.from);check(e.to);
          const patch=structuredClone(edit.change);
          if(Object.hasOwn(patch,'relation'))e.relation=patch.relation;
          if(Object.hasOwn(patch,'strength'))e.strength=patch.strength;
          if(Object.hasOwn(patch,'gap'))e.gap=patch.gap;
          if(Object.hasOwn(patch,'maxGap'))e.maxGap=patch.maxGap;
          if(Object.hasOwn(patch,'priority'))e.priority=patch.priority;
        }else{check(edit.id);d=revise(d,edit.id,edit.change)}
      }
      const {project}=compileSemantic(d);
      const next=project.sources[0].graph;
      const moved=doc.objects.filter((o,i)=>JSON.stringify(o)!==JSON.stringify(next.objects[i])).map(o=>o.id);
      moved.forEach(check);
      const metrics=verifySemantic(project);
      event.failures=metrics.failures;
      event.moved=moved;
      let old;
      try{old=compileSemantic(doc).project}catch{ /* repairing an unsolved input */ }
      const tiles=dirtyTiles(old,project);
      event.tiles=tiles?[...tiles]:null;
      if(!metrics.failures.length)pending=next;
      return structuredClone({event,metrics,project,committable:!!pending});
    }catch(error){event.error=error.message;throw error}
  }
  function apply(action){
    if(log.length>=56)throw Error('Transaction limit');
    if(action==='commit'&&pending){past.push(doc);doc=pending;future.length=0}
    else if(action==='undo'&&past.length){future.push(doc);doc=past.pop()}
    else if(action==='redo'&&future.length){past.push(doc);doc=future.pop()}
    else if(action!=='rollback')throw Error('No such transaction');
    pending=null;log.push({action});return snapshot();
  }
  return {snapshot,preview,apply,export(){return structuredClone({version:'v2w-revision/1',initial,budget,log,doc:structuredClone(doc)})}};
}
export function replay(record){
  boundDocument(record);
  if(record.version!=='v2w-revision/1'||record.log.length>64||JSON.stringify(record).length>250000)throw Error('Replay budget');
  const s=session(record.initial,record.budget);
  for(const event of record.log){
    if(event.action==='preview'){
      try{s.preview(event)}catch(e){if(e.message!==event.error)throw e}
    }else s.apply(event.action);
  }
  if(JSON.stringify(record)!==JSON.stringify(s.export()))throw Error('Replay mismatch');
  return s.snapshot();
}
