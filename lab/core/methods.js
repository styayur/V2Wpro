import { grammarSkeleton, validateSkeleton } from "./skeleton.js";
import { hash32, rng } from "./rng.js";
import { describeSkeleton } from "./descriptors.js";
import { explorationProxy } from "./archive.js";
import { turnEnvelope, STOCK_ENVELOPE } from "./envelope.js";

export const METHODS = ["grammar", "adaptive", "lsystem", "ridge", "search"];

// Trilinear value noise with smooth interpolation. Sample three octaves at
// prospective destinations, including vertical variation.
function field(seed, p) {
  let sum = 0;
  for (let k = 0; k < 3; k++) {
    const q = p.map(x => x / (440 >> k)), a = q.map(Math.floor);
    const t = q.map((x,i) => { const f=x-a[i]; return f*f*(3-2*f); });
    for (let mask=0; mask<8; mask++) {
      const corner=a.map((x,i) => x+((mask>>i)&1));
      const weight=t.reduce((w,f,i) => w*((mask>>i)&1 ? f : 1-f),1);
      sum += weight * (hash32(seed,k,...corner)/2147483648-1) / (1<<k);
    }
  }
  return sum;
}

function ridge({seed,nodes,edges,params:p,grow,link}) {
  const r = rng(seed,"ridge");
  const frontier = [grow(0,390,0,0)];
  while (frontier.length && edges.length < p.targetEdges) {
    const i = frontier.shift();
    if (i == null) continue;
    const {p:origin,yaw,depth} = nodes[i];
    if (depth > 2 && r.chance(.24) && link(i,"merge")) continue;
    const candidates = [];
    for (const side of [-1,1]) for (const turn of [.32,.72,1.15]) for (const climb of [-.28,.09,.34]) {
      const length=r.range(285,460);
      const a=yaw+turn*side/2;
      const end=[origin[0]+Math.sin(a)*length,origin[1]+climb*(length-130),origin[2]-Math.cos(a)*length];
      const score=field(seed,end)-Math.abs(end[1]-345)/830;
      candidates.push({turn:turn*side,climb,length,score});
    }
    candidates.sort((a,b)=>b.score-a.score);
    let chosen=0;
    for (const c of candidates) {
      if (chosen*c.turn>0) continue;
      const next=grow(i,c.length,c.turn,c.climb);
      if (next == null) continue;
      frontier.push(next);
      if (chosen || edges.length>=p.targetEdges || (frontier.length>1 && r.chance(.63))) break;
      chosen=c.turn;
    }
  }
}

// Parallel stochastic rewriting, then a bracketed turtle. A rejected production
// prunes only its descendants. A closing bracket restores the preceding tip.
function lsystem({seed,params:p,grow,edges,generation}) {
  const r=rng(seed,"rewrite");
  let word="X";
  for (let n=0;n<5;n++) word=word.replaceAll("X",()=>r.pick(["F[+X]-X","F[-X]+X","FF[+X]X","F[+X][-X]F"]));
  generation.symbols=word.length;
  const stack=[];
  let node=0, turn=0;
  for (const symbol of word) {
    if (edges.length>=p.targetEdges) break;
    if (symbol==="[") stack.push([node,turn]);
    if (symbol==="]") [node,turn]=stack.pop();
    if (symbol==="+" || symbol==="-") turn=(symbol==="+"?1:-1)*r.range(.68,1.22);
    if (symbol!=="F" || node==null) continue;
    node=edges.length===0 ? grow(0,365,0,0) : grow(node,r.range(250,430),turn || r.range(-.48,.48),
      r.range(-.26,.32),stack.length?"branch":"trunk");
    turn=0;
  }
}

export function makeSkeleton(seed,method,params={},limits) {
  if (!Number.isInteger(seed) || seed<0 || seed>0xffffffff) throw Error("Expected a uint32 seed");
  if (!METHODS.includes(method)) throw Error("Unknown skeleton method: "+method);
  const targetEdges=params.targetEdges ?? (method==="grammar"?9:rng(seed,"extent").int(8,15));
  if (!Number.isInteger(targetEdges) || targetEdges<3 || targetEdges>20) throw Error("Expected 3–20 edges");
  const config={...params,targetEdges};
  if (method==="search") {
    const radius=turnEnvelope(STOCK_ENVELOPE.speed.boost).radiusM;
    const trials=Array.from({length:4},(_,i)=>{
      const candidate=grammarSkeleton(i?hash32(seed,i):seed,config,{limits});
      const d=describeSkeleton(candidate);
      const excessive=candidate.edges.filter(e=>e.stats.curvatureMax*radius>1).length;
      const score=validateSkeleton(candidate,{limits}).ok ?
        explorationProxy(d) + Math.min(3,d.heightRangeM/100) - 2*excessive : -Infinity;
      return {candidate,score};
    });
    trials.sort((a,b)=>b.score-a.score);
    const best=trials[0].candidate;
    return {...best,seed,method,generation:{...best.generation,
      trials:trials.map(({candidate,score})=>({seed:candidate.seed,score,rejections:candidate.rejections}))}};
  }
  const program=method==="ridge"?ridge:method==="lsystem"?lsystem:undefined;
  return grammarSkeleton(seed,config,{limits,method,program});
}
