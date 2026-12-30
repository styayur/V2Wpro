import {tidalTile} from './tidal.js';
import {tileSignature} from './flight.js';

const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
  Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const bounded=(v,max)=>Number.isFinite(v)&&Math.abs(v)<=max;
export function parseTidalRepair(input,theme,seed){
  if(!exact(input,['format','theme','seed','opening','edits'])||input.format!=='v2w-tidal-repair/1'||
    input.theme!==theme||!['snowmelt','estuary'].includes(theme)||seed!==(seed>>>0)||seed!==input.seed||
    ![0,8,16,24].includes(input.opening)||!Array.isArray(input.edits)||!input.edits.length||input.edits.length>24)return null;
  const edits=[],seen=new Set();
  for(const e of input.edits){
    if(!exact(e,['cell','side','rib','shift','lift']))return null;
    const {cell,side,rib,shift,lift}=e;
    if(!Number.isInteger(cell)||cell< -13||cell>2||![-1,1].includes(side)||
      !Number.isInteger(rib)||rib<0||!bounded(shift,4)||!bounded(lift,3))return null;
    const cadence=((cell%7)+7)%7;
    if(rib>=(cadence===3?1:cadence===5?2:3))return null;
    const key=[cell,side,rib].join(',');
    if(seen.has(key))return null;
    seen.add(key);
    edits.push({cell,side,rib,shift,lift});
  }
  return {format:input.format,theme,seed,opening:input.opening,edits};
}

// A rib is a closed loft. Translating the entire span preserves its thickness,
// winding and material seams. The deck, piers and opposite bank keep their bytes.
export function repairedTidalTile(theme,seed,x,z,far,repair){
  const plan=parseTidalRepair(repair,theme,seed);
  if(!plan)throw RangeError('Invalid local repair');
  const tile=tidalTile(theme,seed,x,z,far,plan.opening);
  if(x!==0)return tile;
  let changed=false;
  for(const {cell,side,rib,shift,lift} of plan.edits){
    if(cell!==z||far&&rib>0)continue;
    const id=[theme,seed,'tidal',cell,side,rib].join('.');
    const span=tile.spans.find(s=>s.id===id);
    if(!span)throw Error('Missing repair owner');
    for(let i=span.first*3;i<span.end*3;i+=3){
      tile.positions[i]+=shift;
      tile.positions[i+1]+=lift;
    }
    changed=true;
  }
  if(changed)tile.fingerprint=tileSignature(seed,x,z,tile.positions);
  return tile;
}
