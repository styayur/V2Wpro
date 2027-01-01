import {isCosmos} from '../stream/cosmos.js';
import {geometryRules} from './project.js';
import {basinWidth} from '../stream/basin.js';
import {isGeo,size} from '../stream/index.js';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=(x,z)=>x+','+z;

// A cell owns vegetation and lots sampled outside its bounds, and links
// by segment midpoint. Invalidate both footprints including their halo.
// A changed watercourse affects downstream terrain and tributary mouths.
export function dirtyTiles(before,after){
  if(!before||before.generator!==after.generator||before.seed!==after.seed||
    before.theme!==after.theme)return null;
  if(isCosmos(after.theme)){
    const {districts:a,...old}=geometryRules(before.rules),{districts:b,...next}=geometryRules(after.rules);
    if(!same(old,next))return null;
    // Density changes are confined to one cell. Roads, grade and shorelines
    // are functions of the shared rules and absolute coordinates only.
    const lookup=rows=>new Map(rows.map(d=>[key(d.x,d.z),d.intensity]));
    const left=lookup(a),right=lookup(b);
    const changed=new Set([...left.keys(),...right.keys()].filter(k=>left.get(k)!==right.get(k)));
    if(!before.atlas!==!after.atlas)return null;
    // One cell of halo covers border samples and grading. Compare old and
    // new supports, including shrinking brushes and deleted edits.
    if(before.atlas){
      const cells=rows=>new Map(rows.map(s=>[key(s.x,s.z),s]));
      const l=cells(before.atlas.styles),r=cells(after.atlas.styles);
      // The catchment reads up to eight 55 m steps including interpolation,
      // upstream deposition and slope. Four tiles cover the diagonal plus
      // a half-cell, grading and the style brush itself.
      const halo=[...l.values(),...r.values()].some(s=>s.watershed>0)?4:1;
      for(const id of new Set([...l.keys(),...r.keys()])){
        const u=l.get(id),v=r.get(id);
        if(same(u,v))continue;
        const {x,z}=u??v,extent=Math.ceil(Math.max(u?.radius??0,v?.radius??0)+halo);
        for(let i=-extent;i<=extent;i++)for(let j=-extent;j<=extent;j++){
          if(Math.hypot(i,j)<=extent)changed.add(key(i+x,j+z));
        }
      }
    }
    return changed;
  }
  if(!isGeo(after.theme))return null;
  const {plan:a,paths:p=[],...old}=geometryRules(before.rules);
  const {plan:b,paths:q=[],...next}=geometryRules(after.rules);
  if(!same(old,next))return null;
  const ids=new Set([...a,...b].map(o=>o.id)),dirty=new Set();
  const rect=(u,v,margin)=>{
    for(let x=Math.floor((Math.min(u.x,v.x)-margin)/size);x<=Math.floor((Math.max(u.x,v.x)+margin)/size);x++)
      for(let z=Math.floor((Math.min(u.z,v.z)-margin)/size);z<=Math.floor((Math.max(u.z,v.z)+margin)/size);z++)
        dirty.add(key(x,z));
  };
  let changed=false;
  for(const id of ids){
    const u=a.find(n=>n.id===id),v=b.find(n=>n.id===id);
    if(same(u,v))continue;
    changed=true;
    for(const n of [u,v])if(n){
      if(n.kind==='waypoint')return null;
      if(n.kind==='bend'){
        // Only a bed-width edit. bank(), branch origins, stage and flow
        // direction are invariant. Linear interpolation ends at neighbours,
        // with a 150 m taper outside the first/last control. The primary
        // station owns half a basin either side. Include edge samples,
        // vegetation, parcels and projecting structures in the halo.
        if(!u||!v||!same({...u,w:v.w},v))return null;
        const bends=a.filter(p=>p.kind==='bend').sort((p,q)=>p.z-q.z);
        const i=bends.indexOf(u);
        rect({x:110-basinWidth/2,z:bends[i-1]?.z??u.z-150},
          {x:110+basinWidth/2,z:bends[i+1]?.z??u.z+150},190);
        break;
      }
      rect(n,n,190);
    }
  }
  if(!changed&&!same(a,b))return null;
  // A pad may change the elevation of a passing deck without being an endpoint.
  if(changed||!same(p,q))for(const [plan,paths] of [[a,p],[b,q]])
    for(const e of paths)rect(...[e.from,e.to].map(id=>plan.find(o=>o.id===id)),12);
  return dirty;
}

// Diagnostic only. Hash every transmitted visual and physical buffer.
export function tileDigest(tile){
  let h=2166136261;
  for(const a of [tile.positions,tile.colors,tile.liquid,tile.groups])if(a){
    for(const v of new Uint32Array(a.buffer,a.byteOffset,a.length))h=Math.imul(h^v,16777619);
  }
  return (h>>>0).toString(16).padStart(8,'0');
}
