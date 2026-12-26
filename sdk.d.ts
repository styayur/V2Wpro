import type {Theme,GeoTheme,Rules,GeoRules} from './stream/index.js';
export * from './src/agent.js';
export type Point=[number,number,number];
export type View={mode:'orbit'|'overview'|'flight'|'detail'|'section'|'surface'|'lower',position:Point,target:Point,cut:number};
export type Settings=(Rules|GeoRules)&Partial<Record<'water'|'sunlight'|'mist'|'warmth'|'speed'|'radius',number>>;
interface Envelope {format:'v2w-project/1',name:string,generator:string,seed:number,sources:object[],view:View|null}
export interface Project extends Envelope {theme:Theme|GeoTheme,rules:Settings}
export interface LegacyProject extends Envelope {theme:'local',ir:object}
export interface Semantic {version:'v2w-semantic/1',seed:number,theme:GeoTheme,sources:object[],objects:object[],relations:object[],intent:object,regions:object[],constraints:object[],measurements:object[],shots:object[]}
export function readProject(input:unknown):Project|LegacyProject;
export function makeProject(theme:Theme|GeoTheme,seed:number,name?:string,rules?:Settings,sources?:object[]):Project;
export function brief(text:string,seed?:number):Semantic;
export function validateSemantic(input:unknown):Semantic;
export function fuse(inputs:object[]):Semantic;
export function compileSemantic(input:Semantic):{project:Project,warnings:string[]};
export function verifySemantic(project:Project):{bindings:object[],links:object[],navigation:{underground:{id:string}[]},failures:string[],warnings:string[]};
export function replay(record:object):{doc:Semantic,remaining:number,budget:number,log:object[],conflicts:object[]};
export function spatialQuery(project:Project):{
  readonly epoch:number;
  replace(p:Project):number;
  occupy(items:{id:string,center:Point,radius:number,start:number,end:number}[]):number;
  probe(p:Point,t:number,epoch:number):{epoch:number,distance:number,capped:boolean,normal:Point|null,sign:'unknown'|'inside-sphere'};
  gallery(id:string,t:number,epoch:number):{epoch:number,id:string,layer:number,collision:object,blocked:string[],clear:boolean};
};
export function flightRegion(input:unknown):{
  format:'v2w-flight-region/1',bytes:Uint8Array,
  colliders:{id:string,positions:Float32Array,translation:Point}[],
  spawn:{position:{x:number,y:number,z:number},yaw:number,pitch:number,speed:number}
};
export function readDiagnostic(input:unknown,expectedDigest:string,bytes?:number):{outcome:string,sha256:string,impacts:number,longestContinuousMeters:number};
export interface Observation {origin?:string,confidence:number,candidates?:string[],unknown:string[]}
export function evidenceState(node:Observation,edge?:{confidence:number,supportConfidence?:number},other?:Observation):{object:'unknown'|'specified'|'inferred',relation:'unknown'|'inferred'|null,unknown:string[]};
export const capabilities:{project:string,agent:string,revision:string,spatial:string,stream:string[],flight:{format:string,themes:GeoTheme[],coordinates:string,geometry:string,tiles:number[],tileMeters:number,consumers:string[],motion:string,unsupported:string[]},experimental:string[]};
