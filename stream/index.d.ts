export const themes: readonly ['celestial-archipelago','silk-expanse','luminous-subterra'];
export type Theme = typeof themes[number];
export const recipe: 'v2w-stream/1';
export const size: 220;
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
  hints: {kind:'route'|'surface'|'socket'; id:string; position:Point}[];
  bridges:number; islands:number; buildings:number;
  fingerprint:number;
}
export function generateTile(theme:Theme, seed:number, x:number, z:number,rules?:Rules,replay?:'0.8.0'): StreamTile;
export function generateOutlook(theme:Theme, seed:number, x:number, z:number,rules?:Rules): StreamTile;
