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
export function createVerifier(options?:{bytes?:number}):{verify:typeof verifySemantic;stats():{resident:number;entries:number;hits:number;builds:number};clear():void};
export interface DepthFrame {width:number;height:number;fx:number;fy:number;cx:number;cy:number;depth:ArrayLike<number>;confidence?:ArrayLike<number>}
export function pointMap(input:DepthFrame & {backend:string}):{width:number;height:number;depth:Float32Array;normals:Float32Array;points:Float32Array;confidence:Float32Array;backend:string;origin:'inferred';metric:'UNKNOWN'};
export function inferGeometry<T extends {width:number;height:number}>(backend:{id:string;infer(input:T,options:{signal?:AbortSignal}):Promise<DepthFrame>},input:T,options?:{signal?:AbortSignal}):Promise<ReturnType<typeof pointMap>>;
type Landmark={local:number[];world:number[]};
export function locateView(pairs:Landmark[],tolerance?:number):{status:'UNKNOWN';reason:string}|{status:'INFERRED';matrix:number[];inliers:number[];rms:number};
export interface EvidenceView {source:{kind:'image'|'video'|'glb'|'text';file:string};pairs:Landmark[];detections:{center:number[];scale:number[];kind:string;confidence:number}[]}
export function registerScene(views:EvidenceView[],options?:{seed?:number;theme?:GeoTheme;gate?:number}):{status:'INFERRED'|'UNKNOWN';poses:ReturnType<typeof locateView>[];issues:object[];doc:Semantic|null};
type FlightPoint={x:number;y:number;z:number};
interface SweepAdapter {
  addChunk(chunk:{id:string;origin:FlightPoint;chunkX:number;chunkZ:number;geometry:object;bounds:object}):void;
  sweepSphere(a:FlightPoint,b:FlightPoint,radius:number):{fraction:number;surfaceId:string;point?:FlightPoint}|null;
  dispose():void;
}
export function studyTidalFlight(trace:unknown,adapter:new()=>SweepAdapter,options?:{revise?:boolean}):{
  format:'v2w-tidal-study/1';theme:GeoTheme;seed:number;world:'v2w-tidal/1';scope:'recorded chords';
  startCell:number;endCell:number;trials:({opening:number;status:'NO_CONTACT';ticks:number}|{opening:number;status:'HIT';tick:number;fraction:number;surface:string;chord:'recorded'|'attempted';feature:string|null;editable:boolean}|{opening:number;status:'UNKNOWN';tick:number;reason:'unreproduced impact'})[];
  impactAudit:{reported:number;reproduced:number;unresolved:number[]};
  revision:{theme:import('./stream/tidal.js').TidalKey;seed:number}|null;
  recommendation:0|8|16|24|null;interior:'UNKNOWN';coverageOutsideCorridor:'UNKNOWN'
};
export function planWorld(intent:string|Semantic,options?:{seed?:number;budget?:number}):{format:'v2w-plan/1';intent:Semantic;candidates:object[];selected:number|null;project:Project|null};
export type WorkshopEvent={kind:'flight';target:string;trace:{from:number[];to:number[];hit:number[];impacts:number};budget?:number}|{kind:'edit';scope:string[];edits:object[]}|{kind:'undo'|'redo'};
export interface WorkshopState {doc:Semantic;revision:number;undo:number;redo:number}
export function createWorkshop(input:Semantic,options?:{writeIds?:string[]}):{dispatch(event:WorkshopEvent,expectedRevision:number):WorkshopState&{decision:object;project:Project};snapshot():WorkshopState;export():object};
export function restoreWorkshop(record:object,options?:{writeIds?:string[]}):ReturnType<typeof createWorkshop>;
export interface DepthView {packet:DepthFrame & {origin:'inferred';backend:string;depth:number[]};info:{file:string;sha256:string}}
export function depthViews(reference:DepthView,others:(DepthView & {registration:{reference:string;current:string;status:'INFERRED'|'UNKNOWN';pairs:Landmark[]}})[],seed?:number):Semantic;
export function depthScene(input:DepthFrame & {origin:'inferred';backend:string},info:{file:string;sha256:string},seed?:number):Semantic;
