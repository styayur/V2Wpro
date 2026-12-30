import type {GeoTile,streamSpawn} from './index.js';
export const cosmosVersion:'v2w-cosmos/1';
export const cosmosThemes:readonly ['shipyard','strait','highport'];
export type CosmosTheme=typeof cosmosThemes[number];
export type CosmosKey=`v2w014-${CosmosTheme}`;
export type CoastParameter='uplift'|'rain'|'fractures'|'industry'|'canopy'|'designSpeed'|'hull'|'turnRadius'|'acceleration'|'reaction'|'maneuver'|'followHeight'|'baySpacing';
export type District={x:number;z:number;intensity:number};
export type CosmosRules=Partial<Record<CoastParameter,number>>&{districts?:District[]};
export const cosmosLimits:Record<CoastParameter,[number,number,number]>;
export function isCosmos(theme:unknown):theme is CosmosTheme;
export function cosmosRules(theme:CosmosTheme,input?:CosmosRules):Required<CosmosRules>;
export function cosmosKey(theme:CosmosTheme):CosmosKey;
export function readCosmosKey(key:unknown):{theme:CosmosTheme}|null;
export function cosmosPath(theme:CosmosTheme,seed:number,rules?:CosmosRules):(z:number)=>[number,number,number];
export function cosmosEnvelope(theme:CosmosTheme,seed:number,rules?:CosmosRules):{
  curvature:number; acceleration:number; angularRate:number;halfWidth:number; drop:number; overhead:number;
};
export function cosmosTile(theme:CosmosTheme,seed:number,x:number,z:number,far?:boolean,rules?:CosmosRules):GeoTile;
export function cosmosSpawn(theme:CosmosTheme,seed:number,rules?:CosmosRules):ReturnType<typeof streamSpawn>;
export function cosmosRoute(theme:CosmosTheme,seed:number,rules?:CosmosRules):{id:string;position:{x:number;y:number;z:number};radius:number}[];
export function coastSurvey(theme:CosmosTheme,seed:number,x:number,z:number,rules?:CosmosRules):{
  height:number;runoff:number;sediment:number;moisture:number;temperature:number;access:number;pressure:number;
};
