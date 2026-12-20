export const themes: readonly ['celestial-archipelago','silk-expanse','luminous-subterra'];
export type Theme = typeof themes[number];
export const recipe: 'v2w-stream/1';
export const size: 220;
export const geoThemes:readonly ['snowmelt','estuary'];
export const geoVersion:'v2w-geography/1';
export type GeoTheme=typeof geoThemes[number];
export type GeoKey='relief'|'erosion'|'discharge'|'forest'|'temperature'|'settlement'|'rain'|'meander';
export interface Anchor {id:string;kind:'hall'|'grove'|'bend'|'plaza'|'beacon'|'rock'|'waypoint';x:number;z:number;w:number;d:number;h:number;yaw:number}
export type GeoRules=Partial<Record<GeoKey,number>>&{plan?:Anchor[]};
export const limitsGeo:Record<GeoKey,[number,number,number]>;
export function isGeo(value:unknown):value is GeoTheme;
export function geoRules(theme:GeoTheme,input?:GeoRules):Required<GeoRules>;
export function geoEntry(theme:GeoTheme):number[];
export function stage(z:number):number;
export interface GeoSample {
  x:number;z:number;h:number;wet:number;heat:number;shade:number;
  flow:{axis:number;kind:'channel'|'lake'|'tributary';level:number;mouth:number;shore:number;main:number;delta:number;width:number;volume:number};
  city:{c:number;cz:number;dx:number;dz:number;side:number;rank:number;columns:number;rows:number;extent:number;depth:number;inside:boolean;road:number;grade:number;zone:string}|null
}
export function basin(theme:GeoTheme,seed:number,rules?:GeoRules):{
  r:Required<GeoRules>;seed:number;theme:GeoTheme;town:boolean;roads:Anchor[];
  sample(x:number,z:number):GeoSample;bank(c:number,z:number):number;
  district(x:number,z:number):NonNullable<GeoSample['city']>;
  hydro(x:number,z:number,c?:number):GeoSample['flow'];
  branch(c:number,mouth:number,side:number,u:number):{x:number;z:number;level:number};
  cave(x:number,z:number):{a:number;b:number;top:boolean;bottom:boolean;skylight:boolean;drop:boolean};
  shaft(z:number,lower?:boolean):number;level(z:number,layer:number):number;
};
export function geoPose(theme:GeoTheme,seed:number,rules?:GeoRules,mode?:string):{position:number[];target:number[];cut:number};
export function community(sample:GeoSample,slope:number):string;
export interface GeoTile extends StreamTile {
  x:number;z:number;far:boolean;liquid:Float32Array;biomes:Record<string,number>;
  details:{trees:number;waterCells:number;openings:number;subterranean:number};
  trace:({kind:string;a:number[];b:number[]}|({id:string}&Point))[];
  lots:({id:string;zone:string;w:number;d:number;h:number;yaw:number}&Point)[];
}
export function geography(theme:GeoTheme,seed:number,x:number,z:number,rules?:GeoRules,far?:boolean):GeoTile;
export function network(theme:GeoTheme,seed:number,rules?:GeoRules,x?:number,z?:number):{
  nodes:{id:string;x:number;z:number;level:number;kind:string}[];edges:{from:string;to:string}[];outlet:string
};
export function watershed(theme:GeoTheme,seed:number,rules?:GeoRules,x?:number,z?:number,radius?:number,stride?:10|20|40|80):{
  total:number;width:number;stride:number;origin:number[];fill:number;areas:Record<string,number>;
  cells:{height:number;filled:number;next:number;area:number;outlet:string|null}[]
};
export type Rule = 'scale'|'relief'|'valley'|'shafts'|'forest'|'settlement'|'links'|'width';
export type Rules = Partial<Record<Rule,number>>;
export const limits: Record<Rule,[number,number,number]>;
export function controls(theme:Theme):Rule[];
export function parameters(theme:Theme,rules?:Rules):Rules;
export function tideway(theme:Exclude<Theme,'luminous-subterra'>,seed:number,rules?:Rules): {
  height:(x:number,z:number)=>number;
  axis:(lane:number,along:number)=>number;
  level:number;
  reach:number;
};
export function karstHeights(seed:number,rules?:Rules): (x:number,z:number)=>{surface:number;vault:number;bed:number};
export function isStreamTheme(value: unknown): value is Theme;
type Point = {x:number; y:number; z:number};
export function streamSpawn(theme:Theme,seed:number): {position:Point; yaw:number; pitch:number; speed:number};
export interface StreamTile {
  layout: string;
  positions: Float32Array;
  colors: Float32Array;
  spans: {first:number; end:number; id:string}[];
  hints: {kind:'route'|'surface'|'socket'|'path'; id:string; position:Point}[];
  bridges:number; islands:number; buildings:number;
  fingerprint:number;
}
export function generateTile(theme:Theme, seed:number, x:number, z:number,rules?:Rules,replay?:'0.8.0'): StreamTile;
export function generateOutlook(theme:Theme, seed:number, x:number, z:number,rules?:Rules): StreamTile;
export const crossingRecipe:'v2w-crossing/1';
export function crossingTile(theme:GeoTheme,seed:number,x:number,z:number,far?:boolean):GeoTile;
export function crossingSpawn(theme:GeoTheme,seed:number):ReturnType<typeof streamSpawn>;
export function tileSignature(seed:number,x:number,z:number,positions:Float32Array):number;
