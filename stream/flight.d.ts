import type {GeoTheme,GeoTile,streamSpawn} from './index.js';
export const crossingRecipe:'v2w-crossing/1';
export function crossingTile(theme:GeoTheme,seed:number,x:number,z:number,far?:boolean):GeoTile;
export function crossingSpawn(theme:GeoTheme,seed:number):ReturnType<typeof streamSpawn>;
export function tileSignature(seed:number,x:number,z:number,positions:Float32Array):number;
