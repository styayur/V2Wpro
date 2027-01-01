import type {GeoTheme} from './index.js';
type FlightPoint={x:number;y:number;z:number};
interface SweepAdapter {
  addChunk(chunk:{id:string;origin:FlightPoint;chunkX:number;chunkZ:number;geometry:object;bounds:object}):void;
  sweepSphere(a:FlightPoint,b:FlightPoint,radius:number):{fraction:number;surfaceId:string;point?:FlightPoint}|null;
  dispose():void;
}
export function studyTidalFlight(trace:unknown,adapter:new()=>SweepAdapter,options?:{revise?:boolean}):{
  format:'v2w-tidal-study/1';theme:GeoTheme;seed:number;world:'v2w-tidal/1';scope:'recorded chords';
  repair?:import('./repair.js').TidalRepair;
  startCell:number;endCell:number;trials:({opening:number;status:'NO_CONTACT';ticks:number}|{opening:number;status:'HIT';tick:number;fraction:number;surface:string;chord:'recorded'|'attempted';feature:string|null;editable:boolean}|{opening:number;status:'UNKNOWN';tick:number;reason:'unreproduced impact'})[];
  impactAudit:{reported:number;reproduced:number;unresolved:number[]};
  revision:{theme:import('./tidal.js').TidalKey;seed:number}|null;
  recommendation:0|8|16|24|null;interior:'UNKNOWN';coverageOutsideCorridor:'UNKNOWN'
};
