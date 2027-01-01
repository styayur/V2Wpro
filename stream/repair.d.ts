import type {GeoTile} from './index.js';
import type {studyTidalFlight} from './study.js';

export type TidalRepair = {
  format:'v2w-tidal-repair/1'|'v2w-tidal-repair/2';
  theme:'snowmelt'|'estuary'; seed:number; opening:0|8|16|24;
  edits:Array<{cell:number; side:-1|1; rib:number; shift:number; lift:number}>;
}
export function parseTidalRepair(value:unknown,theme:string,seed:number):TidalRepair|null;
export function repairedTidalTile(theme:TidalRepair['theme'],seed:number,x:number,z:number,far:boolean,repair:TidalRepair):GeoTile;
type Point={x:number;y:number;z:number};
export type TidalRepairResult = {
  contacts:Array<{run:number;tick:number;feature:string|null;envelope:'shield'|'hull';intended:Point;actual:Point}>;
  guidance:Array<{x:number;y:number}>;
} & ({status:'UNRESOLVED';reason:string;repair:null} |
     {status:'REPAIRED'|'GUIDANCE'|'UNCHANGED';repair:TidalRepair|null;checked:number;iteration:number;objective:number;
      forecast?:{kind:'constant velocity';ticks:number;branches:number;checked:number;
        challenge:{margin:number;witness:null|{run:number;tick:number;chord:'projected';from:number}}};
      tube:{fallback:boolean;margin:number;liftCost:number;steeringCost:number;
        challenge:{margin:number;witness:null|{run:number;tick:number;chord:'recorded'|'intended'}}}});
export function repairTidalFlights(traces:readonly unknown[],adapter:Parameters<typeof studyTidalFlight>[1],
  options?:{steering?:number;runout?:number;margin?:number;liftCost?:number;steeringCost?:number}):TidalRepairResult;
