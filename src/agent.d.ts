type Point = [number, number, number];
type Edit = {id:string, change:{position?:Point, scale?:Point, yaw?:number}};
type Params = {
  'semantic.query':{id:string};
  'evidence.inspect':{index:number};
  'constraints.optimize':{scope:string[]};
  'spatial.query':{point:Point};
  'world.preview':{scope:string[],edits:Edit[]};
  'world.commit':{ticket:number};
  'motion.diagnose':{from:Point,to:Point};
};
type Empty = 'world.inspect'|'constraints.validate'|'navigation.inspect'|'world.rollback'|
  'world.undo'|'world.redo'|'world.regenerate'|'revision.replay'|'project.export';
type Header = {version:'v2w-agent/1',revision:number};
export type Request = Header & ({method:Empty,params:Record<string,never>} |
  {[K in keyof Params]:{method:K,params:Params[K]}}[keyof Params]);
export type ErrorCode = 'INVALID'|'DENIED'|'STALE'|'LIMIT'|'CANCELLED'|'TIMEOUT'|'CONFLICT'|'INTERNAL';
export type Response = Header & ({ok:true,result:Record<string,unknown>}|
  {ok:false,error:{code:ErrorCode,message:string}});
export function createAgent(input:object,options?:{
  writeIds?:string[],budget?:number,timeoutMs?:number,maxCalls?:number
}):(request:Request,options?:{signal?:AbortSignal})=>Promise<Response>;
