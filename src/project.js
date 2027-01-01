import {makeAtlas,readAtlas} from '../stream/memory.js';
import {isCosmos,cosmosRules,cosmosVersion} from '../stream/cosmos.js';
import {readScene} from './scene.js';
import {validateSemantic} from './semantic.js';
import {boundDocument} from './morph.js';
import {validate} from './validate.js';
import {recipe,parameters,isStreamTheme,isGeo,geoRules,geoVersion} from '../stream/index.js';
// Project storage and historical recipes follow the authoring application.
// Optional stream packages carry their own identities (e.g. v2w-tidal/1).
import pkg from '../package.json' with {type:'json'};

export const generator = recipe+'@'+pkg.version;
export const format = 'v2w-project/1';
export const modes = ['orbit','overview','flight','detail','section','surface','lower'];
export const looks = {
  water:[-90,90,0], sunlight:[.2,2,1], mist:[.45,1.7,1], warmth:[-.5,.5,0],
  speed:[5,180,66], radius:[.3,6,3.2]
};
function check(ok,field) {if(!ok) throw Error('Invalid project · '+field)}
export function settings(theme,input={}) {
  check(input && typeof input==='object' && !Array.isArray(input),'rules');
  const geom=Object.create(null), result={};
  for(const [k,v] of Object.entries(input)) if(!Object.hasOwn(looks,k)) geom[k]=v;
  Object.assign(result,isCosmos(theme)?cosmosRules(theme,geom):isGeo(theme)?geoRules(theme,geom):parameters(theme,geom));
  for(const [k,[min,max,initial]] of Object.entries(looks)) {
    if((isGeo(theme)||isCosmos(theme))&&k==='water'){check(!Object.hasOwn(input,k),'river stage');continue}
    const value=Object.hasOwn(input,k)?input[k]:initial;
    check(Number.isFinite(value) && value>=min && value<=max,k);
    result[k]=value;
  }
  return result;
}
export function geometryRules(rules) {
  return Object.fromEntries(Object.entries(rules).filter(([k])=>!Object.hasOwn(looks,k)));
}
export function makeProject(theme,seed,name=theme,rules={},sources=[]) {
  check((isGeo(theme)||isStreamTheme(theme)||isCosmos(theme)) && seed===(seed>>>0),'theme / seed');
  return {format,generator:isCosmos(theme)?cosmosVersion+'@'+pkg.version:isGeo(theme)?geoVersion+'@'+pkg.version:generator,theme,name,seed,rules:settings(theme,rules),sources,view:null};
}
export function makeAtlasProject(input,name) {
  const atlas=readAtlas(input),{theme,seed,rules}=atlas;
  return {...makeProject(theme,seed,name??theme,rules),atlas};
}
export function withAtlas(p,atlas){
  return {...p,atlas,generator:atlas.generator,rules:settings(p.theme,{...p.rules,...atlas.rules})};
}
export function syncAtlas(p){
  const a=p.atlas;
  if(!a)return p;
  const rules=geometryRules(p.rules);
  if(p.seed!==a.seed)return withAtlas(p,makeAtlas(p.theme,p.seed,rules));
  if(JSON.stringify(a.rules)===JSON.stringify(rules))return p;
  // Raw JSON may replace several district owners. Start a new local history
  // for that operation. The studio's full-project undo still retains it.
  const reset=JSON.stringify(a.rules.districts)!==JSON.stringify(rules.districts);
  return withAtlas(p,readAtlas({...a,rules,revision:a.revision+1,...(reset?{past:[],future:[]}:{})}));
}
function irProject(data) {
  validate(data);
  check(data.assets.every(a=>a.uri==='assets/beacon.glb'),'external asset');
  return {format,generator:'WorldIR/'+data.version,theme:'local',seed:data.seed,
    name:data.name,ir:data,sources:[],view:null};
}
const point=(p)=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e10);
export function readProject(data) {
  if(data?.version==='1.0'||data?.version==='2.0')return irProject(data);
  check(data?.format===format,'version');
  const {theme,seed,name,view,sources,rules}=data;
  // Validate the nested WorldIR independently. Its legacy "prototype" selector
  // is only allowed at the root of a 1.0 document.
  const {ir,...envelope}=data;
  boundDocument(envelope);
  check(typeof name==='string'&&name.trim().length>0&&name.length<=120,'name');
  check(Array.isArray(sources)&&sources.length<=32&&JSON.stringify(sources).length<=65536,'sources');
  check(sources.every(s=>s&&typeof s==='object'&&!Array.isArray(s)),'source record');
  for(const s of sources){
    if(s.kind==='scene'||s.kind==='semantic'){
      const g=s.graph;
      check(g?.theme===theme,'source graph');
      if(s.kind==='scene')readScene(g);
      else validateSemantic(g);
    }
  }
  const p=ir?irProject(ir):makeProject(theme,seed,name,rules,sources);
  check(ir?!rules:!Object.hasOwn(data,'ir'),'interpreter');
  // Preserve historical producing identities for GLB-bound diagnostics.
  if(!ir&&isCosmos(theme)&&data.generator===cosmosVersion+'@0.14.0')p.generator=data.generator;
  if(Object.hasOwn(data,'atlas')){
    const atlas=readAtlas(data.atlas);
    check(!ir&&theme===atlas.theme&&seed===atlas.seed&&data.generator===atlas.generator&&
      JSON.stringify(geometryRules(p.rules))===JSON.stringify(atlas.rules),'atlas binding');
    p.atlas=atlas;
  }
  if(!ir&&!isCosmos(theme)){
    if(isStreamTheme(theme)&&[recipe+'@0.8.0',recipe+'@0.8.1'].includes(data.generator))p.generator=data.generator;
    if(['0.9.0','0.9.1'].some(v=>data.generator===(isGeo(theme)?geoVersion:recipe)+'@'+v))p.generator=data.generator;
    const prefix=(isGeo(theme)?geoVersion:recipe)+'@';
    const priorFusion=['0.10.0-alpha.2','0.10.0-alpha.3','0.10.0-beta.1','0.10.0-rc.1','0.10.0','0.13.0','0.14.0'].some(v=>data.generator===prefix+v);
    if((priorFusion||data.generator===prefix+'0.10.0-alpha.1'))p.generator=data.generator;
    if(!priorFusion&&!p.generator.endsWith('@0.10.0-alpha.1')&&p.generator!==(isGeo(theme)?geoVersion:recipe)+'@'+pkg.version)
      check(!Object.hasOwn(rules,'galleries')&&!Object.hasOwn(rules,'paths')&&!sources.some(s=>s?.kind==='semantic'),'historical capabilities');
    if(!priorFusion&&p.generator!==generator&&p.generator!==geoVersion+'@'+pkg.version)
      check(!rules.plan?.some(n=>n.lift!==undefined),'historical lift');
  }
  check(data.generator===p.generator&&theme===p.theme&&seed===p.seed,'generator / seed');
  if(!ir)check(rules&&Object.keys(rules).length===Object.keys(p.rules).length,'rule set');
  if(view!==null){
    check(modes.includes(view?.mode)&&point(view.position)&&point(view.target)&&
      Number.isFinite(view.cut)&&Math.abs(view.cut)<=2000,'camera');
    check(Math.hypot(...view.position.map((v,i)=>v-view.target[i]))>.001,'direction');
  }
  return {...p,name,view};
}

// Never write into a library still used by an older live site.
export const libraryKey='v2w.library.toposemantics.mnemosyne.1';
export const previousLibraryKey='v2w.library.toposemantics.stable.1';
const historicalLibraries=['v2w.library.toposemantics.cosmogenesis.1','v2w.library.toposemantics.autogenesis.1',previousLibraryKey,'v2w.library.1'];
function decode(text) {
  const entries=JSON.parse(text);
  check(Array.isArray(entries)&&entries.length<=100,'library');
  const seen=new Set();
  return entries.map(({id,project,star,thumbnail,deleted})=>{
    check(typeof id==='string'&&/^[a-z0-9-]{1,64}$/i.test(id)&&!seen.has(id),'id');
    seen.add(id);
    if(thumbnail)check(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,60000}$/.test(thumbnail),'image');
    return {id,project:readProject(project),star:star===true,deleted:deleted===true,thumbnail};
  });
}
export function loadLibrary(store) {
  // An empty or damaged shelf is still authoritative. Never resurrect
  // deletions by falling back beyond the first generation that exists.
  const primary=[libraryKey,...historicalLibraries].find(
    key=>store.getItem(key)!==null||store.getItem(key+'.previous')!==null
  )??libraryKey;
  for(const key of [primary,primary+'.previous']) {
    try {
      const raw=store.getItem(key);
      if(raw!==null)return {entries:decode(raw),recovered:key!==primary};
    } catch { /* try the last validated snapshot */ }
  }
  return {entries:[],recovered:store.getItem(primary)!==null||store.getItem(primary+'.previous')!==null};
}
export function writeLibrary(store,entries,expected) {
  const raw=JSON.stringify(entries);
  const checked=decode(raw);
  const last=store.getItem(libraryKey);
  if(expected!==undefined&&last!==expected)throw Error('LIBRARY_CONFLICT');
  let valid=false;
  if(last)try{decode(last);valid=true}catch{}
  // Never replace the only copy of an unreadable or newer library.
  if(last!==null&&!valid){
    const previous=store.getItem(libraryKey+'.previous');
    if(previous===null)throw Error('LIBRARY_DAMAGED');
    decode(previous);
  }
  // Recovery copies only need project data. Regenerate previews on save.
  const compact=rows=>JSON.stringify(rows.map(({thumbnail,...row})=>row));
  if(valid)store.setItem(libraryKey+'.previous',compact(decode(last)));
  try{
    store.setItem(libraryKey,raw);
    return checked;
  }catch(e){
    if(e.name!=='QuotaExceededError'||!checked.some(row=>row.thumbnail))throw e;
    const small=compact(checked);
    store.setItem(libraryKey,small);
    return decode(small);
  }
}
