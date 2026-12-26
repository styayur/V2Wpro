// A heuristic score is not a calibrated probability. A confirmed relation
// requires a separate check of the current mesh, never just a strong score.
export function evidenceState(node,edge,other){
  const uncertain=n=>n.origin==='unknown'||n.confidence<.5||n.candidates?.length>1;
  const object=uncertain(node)?'unknown':node.origin==='specified'?'specified':'inferred';
  const relation=!edge?null:!other||uncertain(node)||uncertain(other)||
    Math.min(edge.confidence,edge.supportConfidence??1)<.5?'unknown':'inferred';
  return {object,relation,unknown:[...node.unknown]};
}
