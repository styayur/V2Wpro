import type {CosmosTheme,CosmosRules,District,cosmosRoute,cosmosPath,cosmosSpawn,cosmosTile} from './cosmos.js';
export type AtlasKey=`v2w015-${CosmosTheme}`;
export type Climate={warmth:number;mist:number;storm:number;industry:number;canopy:number;uplift:number};
export type Morphology={fractures:number;baySpacing:number;verticality:number;age:number;watershed:number;season:number};
export type Style=Partial<Climate & Morphology>&{x:number;z:number;radius:number};
export type WharfPilot={wing:number;lead:number;speed:number;drop:number;avoid:number[]};
export function pilotTarget(atlas:Atlas,z:number,policy:WharfPilot):[number,number,number];
export type Flight={pilot?:WharfPilot;impactZ?:number;theme:CosmosTheme;seed:number;strategy:'manual'|'guide'|'glide';samples:number;elapsed:number;distance:number;meanSpeed:number;peakBank:number;nearFraction:number;impacts:number;passed:number;peakHeight:number};
export type AtlasEvent={kind:'zone'|'style';clear:true;x:number;z:number}|({kind:'zone'}&District)|({kind:'style'}&Style)|{kind:'visit';x:number;z:number;tick:number}|{kind:'clock';tick:number;traffic:number}|{kind:'flight';flight:Flight}|{kind:'undo'|'redo'};
export type Atlas={
  format:'v2w-atlas/1';generator:'v2w-cosmos/1@0.15.0';theme:CosmosTheme;seed:number;
  rules:Required<CosmosRules>;revision:number;tick:number;traffic:number;
  visits:{x:number;z:number;tick:number;count:number}[];styles:Style[];archive:Flight[];
  past:object[];future:object[]
};
export function atlasKey(theme:CosmosTheme):AtlasKey;
export function readAtlasKey(key:unknown):{theme:CosmosTheme}|null;
export function makeAtlas(theme:CosmosTheme,seed:number,rules?:CosmosRules):Atlas;
export function readAtlas(input:unknown):Atlas;
export function reviseAtlas(atlas:Atlas,event:AtlasEvent):Atlas;
export function atlasIdentity(atlas:Atlas):string;
export function atlasSurvey(atlas:Atlas,x:number,z:number):ReturnType<typeof import('./cosmos.js').coastSurvey> & {
  basin?:{strength:number;season:number;wind:number;discharge:number;rainfall:number;incision:number;deposition:number;thermal:number}
};
export function atlasTile(atlas:Atlas,x:number,z:number,far?:boolean):ReturnType<typeof cosmosTile>;
export function atmosphereAt(atlas:Atlas,x:number,z:number):Climate & Morphology;
export function atlasPath(atlas:Atlas):ReturnType<typeof cosmosPath>;
export function atlasRoute(atlas:Atlas):ReturnType<typeof cosmosRoute>;
export function atlasSpawn(atlas:Atlas):ReturnType<typeof cosmosSpawn>;
export function proposeAtlas(atlas:Atlas):{atlas:Atlas;strategy:Flight['strategy'];reason:string};
