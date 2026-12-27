import type {GeoTheme,GeoTile,GeoRules,streamSpawn} from './index.js';
export const crossingRecipe:'v2w-crossing/1';
export function crossingTile(theme:GeoTheme,seed:number,x:number,z:number,far?:boolean,rules?:GeoRules):GeoTile;
export function crossingPath(theme:GeoTheme,seed:number,rules?:GeoRules):(z:number)=>number[];
export function crossingSpawn(theme:GeoTheme,seed:number,rules?:GeoRules):ReturnType<typeof streamSpawn>;
export function tileSignature(seed:number,x:number,z:number,positions:Float32Array):number;
