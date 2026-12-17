export const themes: readonly ['celestial-archipelago','silk-expanse','luminous-subterra'];
export type Theme = typeof themes[number];
export const recipe: 'v2w-stream/1';
export const size: 220;
export function tideway(theme:Exclude<Theme,'luminous-subterra'>,seed:number): {
  height:(x:number,z:number)=>number;
  axis:(lane:number,along:number)=>number;
  level:number;
  reach:number;
};
export function karstHeights(seed:number): (x:number,z:number)=>{surface:number;vault:number;bed:number};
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
export function generateTile(theme:Theme, seed:number, x:number, z:number): StreamTile;
export function generateOutlook(theme:Theme, seed:number, x:number, z:number): StreamTile;
