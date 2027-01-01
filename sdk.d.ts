import type {Atlas} from './stream/memory.js';
export {repairTidalFlights,parseTidalRepair,repairedTidalTile} from './stream/repair.js';
export * from './stream/memory.js';
export function makeAtlasProject(input:Atlas,name?:string):Project & {atlas:Atlas};
import type {CosmosTheme,CosmosRules} from './stream/cosmos.js';
import type {Theme,GeoTheme,Rules,GeoRules} from './stream/index.js';
export * from './src/agent.js';
export type Point=[number,number,number];
export type View={mode:'orbit'|'overview'|'flight'|'detail'|'section'|'surface'|'lower',position:Point,target:Point,cut:number};
export type Settings=(Rules|GeoRules|CosmosRules)&Partial<Record<'water'|'sunlight'|'mist'|'warmth'|'speed'|'radius',number>>;
interface Envelope {format:'v2w-project/1',name:string,generator:string,seed:number,sources:object[],view:View|null}
export interface Project extends Envelope {theme:Theme|GeoTheme|CosmosTheme,rules:Settings,atlas?:Atlas}
export interface LegacyProject extends Envelope {theme:'local',ir:object}
export interface Semantic {version:'v2w-semantic/1',seed:number,theme:GeoTheme,sources:object[],objects:object[],relations:object[],intent:object,regions:object[],constraints:object[],measurements:object[],shots:object[]}
export function readProject(input:unknown):Project|LegacyProject;
export function makeProject(theme:Theme|GeoTheme|CosmosTheme,seed:number,name?:string,rules?:Settings,sources?:object[]):Project;
export function brief(text:string,seed?:number):Semantic;
export function validateSemantic(input:unknown):Semantic;
export function fuse(inputs:object[]):Semantic;
export function compileSemantic(input:Semantic):{project:Project,warnings:string[]};
export function verifySemantic(project:Project):{bindings:object[],links:object[],navigation:{underground:{id:string}[]},failures:string[],warnings:string[]};
export function replay(record:object):{doc:Semantic,remaining:number,budget:number,log:object[],conflicts:object[]};
export function spatialQuery(project:Project):{
  readonly epoch:number;
  replace(p:Project):number;
  occupy(items:{id:string,center:Point,radius:number,start:number,end:number,velocity?:Point}[]):number;
  probe(p:Point,t:number,epoch:number):{epoch:number,distance:number,capped:boolean,normal:Point|null,sign:'unknown'|'inside-sphere'};
  field(owners:[number,number][],epoch:number,options?:{cell?:number;range?:number;capacity?:number}):{
    readonly epoch:number;
    sample(p:Point,time:number,refine?:boolean):{epoch:number,status:'RESIDENT',sign:'unknown'|'inside-sphere',lower:number,upper:number|null}|
      {epoch:number,status:'UNKNOWN',sign:'unknown',lower:null,upper:null};
    stats():{tiles:number,cells:number,hits:number,misses:number}
  };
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
export const capabilities:{project:string,agent:string,revision:string,spatial:string,stream:string[],flight:{format:string,themes:(GeoTheme|CosmosTheme)[],coordinates:string,geometry:string,tiles:number[],tileMeters:number,consumers:string[],motion:string,unsupported:string[]},experimental:string[]};
export function createVerifier(options?:{bytes?:number}):{verify:typeof verifySemantic;stats():{resident:number;entries:number;hits:number;builds:number};clear():void};
export interface DepthFrame {width:number;height:number;fx:number;fy:number;cx:number;cy:number;depth:ArrayLike<number>;confidence?:ArrayLike<number>}
export function pointMap(input:DepthFrame & {backend:string}):{width:number;height:number;depth:Float32Array;normals:Float32Array;points:Float32Array;confidence:Float32Array;backend:string;origin:'inferred';metric:'UNKNOWN'};
export function inferGeometry<T extends {width:number;height:number}>(backend:{id:string;infer(input:T,options:{signal?:AbortSignal}):Promise<DepthFrame>},input:T,options?:{signal?:AbortSignal}):Promise<ReturnType<typeof pointMap>>;
type Landmark={local:number[];world:number[]};
export function locateView(pairs:Landmark[],tolerance?:number):{status:'UNKNOWN';reason:string}|{status:'INFERRED';matrix:number[];inliers:number[];rms:number};
export interface EvidenceView {source:{kind:'image'|'video'|'glb'|'text';file:string};pairs:Landmark[];detections:{center:number[];scale:number[];kind:string;confidence:number}[]}
export function registerScene(views:EvidenceView[],options?:{seed?:number;theme?:GeoTheme;gate?:number}):{status:'INFERRED'|'UNKNOWN';poses:ReturnType<typeof locateView>[];issues:object[];doc:Semantic|null};
export {studyTidalFlight} from './stream/study.js';
export function planWorld(intent:string|Semantic,options?:{seed?:number;budget?:number}):{format:'v2w-plan/1';intent:Semantic;candidates:object[];selected:number|null;project:Project|null};
export type WorkshopEvent={kind:'flight';target:string;trace:{from:number[];to:number[];hit:number[];impacts:number};budget?:number}|{kind:'edit';scope:string[];edits:object[]}|{kind:'undo'|'redo'};
export interface WorkshopState {doc:Semantic;revision:number;undo:number;redo:number}
export function createWorkshop(input:Semantic,options?:{writeIds?:string[]}):{dispatch(event:WorkshopEvent,expectedRevision:number):WorkshopState&{decision:object;project:Project};snapshot():WorkshopState;export():object};
export function restoreWorkshop(record:object,options?:{writeIds?:string[]}):ReturnType<typeof createWorkshop>;
export interface DepthView {packet:DepthFrame & {origin:'inferred';backend:string;depth:number[]};info:{file:string;sha256:string}}
export interface DepthSupport {heldOut:number;verified:number}
export interface DepthRegion extends DepthSupport {scale:number}
export type DepthRegistration={reference:string;current:string;status:'INFERRED'|'UNKNOWN';pairs:Landmark[]}&(
  {method?:'reciprocal-pnp/1';depthScale?:number;heldOut?:number;verified?:number;translationClosure?:number;rotationClosure?:number} |
  {method:'local-pnp/1';folds?:4;seamSupport?:number;axis:'x'|'y';cut:number;regions:[DepthRegion,DepthRegion];translationClosure:number;rotationClosure:number;globalLoss:number;localLoss:number} |
  {method:'drift-pnp/1';folds:4;gain:[number,number,number];regions:[DepthSupport,DepthSupport,DepthSupport,DepthSupport];translationClosure:number;rotationClosure:number;globalLoss:number;localLoss:number}
);
export function depthViews(reference:DepthView,others:(DepthView & {registration:DepthRegistration})[],seed?:number):Semantic;
export function depthScene(input:DepthFrame & {origin:'inferred';backend:string},info:{file:string;sha256:string},seed?:number):Semantic;
export function surveyCoast(input:Project):{
  envelope:ReturnType<typeof import('./stream/cosmos.js').cosmosEnvelope>;
  route:{clear:boolean;margin:number;tested:number;metres:number;tightest:Point};
  scope:'static design curve';outside:'UNKNOWN'
};
export interface PointCloud {format:'v2w-points/1';units:'metres';points:Point[]}
export interface CoastRow {pitch:number;axis:[number,number];holes:number;rms:number;members:number[]}
export function inferCoast(input:{cloud?:PointCloud;glb?:Uint8Array;doc?:Semantic;text?:string;source?:{file:string;sha256:string}},seed?:number):{
  project:Project;evidence:{components:number;metric:'UNKNOWN'|'declared';override:boolean;
    views?:{frames:number;matched:number;corrected:number;hashes:string[]};
    repetition:{status:'UNKNOWN';reason:string;alternatives?:CoastRow[]}|({status:'INFERRED'}&CoastRow)}
};
import type {Flight,WharfPilot} from './stream/memory.js';
export type Forecast={id:string;origin:Point;velocity:Point;radius:number;drift?:number;through:number};
export type Passage={fraction:number;delay:number;axial:number;arrival:number;
  blockedBy:null|{id:string;at:number;upperMargin:number};
  tightest:null|{id:string;at:number;margin:number};status:'CLEAR'|'BLOCKED'|'UNKNOWN'};
export function planPassage(atlas:Atlas,obstacles:Forecast[],options?:{fractions?:number[];delays?:number[]}):{
  status:Passage['status'];choice:Passage|null;trials:Passage[];staticMargin:number;outside:'UNKNOWN'};
export function crossingForecast(atlas:Atlas):Forecast[];
export type PilotResponse='progress'|'count';
type Clearance='OPEN'|'IMPACT'|'UNKNOWN';
export type Trial={terminal:null|{through:Clearance;after:Clearance;hit:[number,number]|null;position:Point;distance:number;margin:number};
  status:'FINISHED'|'IMPACT'|'UNKNOWN';flight:Flight;points:Point[];
  witness:{from:Point;intended:Point;point:Point}|null;controls:{lead:number;speed:number;wing:number;response:PilotResponse|'station'}};
export function flyCourse(atlas:Atlas,strategy:Flight['strategy'],response?:PilotResponse):Trial;
export function flyCourse(atlas:Atlas,strategy:'glide',response:'station',pilot:WharfPilot):Trial;
export function runCourse(atlas:Atlas,rounds?:number,response?:PilotResponse):{
  format:'v2w-course/1';atlas:Atlas;trials:Array<Trial & {atlas:Atlas;reason:string}>};
export type WharfTrial=Trial & {atlas:Atlas;origin:string;exposure:number;meanBank:number;peakCurvature:number;turnZ:number|null};
export function evolveCourse(atlas:Atlas,rounds?:number,donor?:Atlas):{
  format:'v2w-evolution/1';atlas:Atlas;donors:WharfTrial[];
  generations:{trials:WharfTrial[];child:WharfTrial[];admitted:boolean;different:boolean;selected:string|null}[]};
