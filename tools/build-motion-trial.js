// Test-only opt-in for independently checked static specimens. Works in
// an isolated host source archive, never in a git checkout or a public build.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {transect} from '../src/transect.js';
import {packet,exportTiles} from '../src/landscape.js';
import {makeProject,geometryRules} from '../src/project.js';
import {themes,geoThemes} from '../stream/index.js';

const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
assert(!fs.existsSync(path.join(root,'.git')));
const revision=JSON.parse(fs.readFileSync(path.join(root,'SOURCE_REVISION.json')));
assert.equal(revision.sourceCommit,'84c9f6e8201387e9d1481d5391152d2a30a4057f');
const sum=b=>createHash('sha256').update(b).digest('hex');
const motion=sum(fs.readFileSync(path.join(root,'vendor/jielliuq-0.6.0.tgz')));
assert.equal(motion,'1d2501f501394562e74790c40e482bc3c78dce3a53d45a2bf958c65a504254ec');
fs.mkdirSync(out,{recursive:true});
const pins={};
function add(name,bytes){
  const file=path.join(out,name+'.glb');
  fs.writeFileSync(file,bytes);
  const info=JSON.parse(execFileSync(process.execPath,['tools/verify-exchange.js',root,file],{encoding:'utf8'}));
  assert.equal(info.triangles,info.collisionTriangles);
  assert(info.triangles>0&&info.surfaceMeshes>0);
  const meta=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+new DataView(bytes.buffer).getUint32(12,true))));
  assert(!meta.animations&&!meta.skins);
  assert(meta.scenes[0].extras.flightEntry);
  const {file:_,...rest}=info;
  pins[name]={...rest,bytes:bytes.length,sha256:sum(bytes)};
}
for(const [name,id,seed] of [['isles',0,16838],['silk',1,507816]]){
  add(name,transect(makeProject(themes[id],seed)));
}
if(process.env.GEOGRAPHY)for(const [i,name] of geoThemes.entries()){
  const q=makeProject(name,i?8131:66107),land=[];
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)land.push(packet({
    x,z,theme:name,seed:q.seed,rules:geometryRules(q.rules),far:false
  }));
  add(name,exportTiles(land,q));
}
const p=makeProject(themes[2],16838),tiles=[];
for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)tiles.push(packet({x,z,theme:p.theme,seed:p.seed,rules:geometryRules(p.rules),far:false}));
add('vault',exportTiles(tiles,p));
const traverse=tiles.filter(t=>t.z!==1);
for(let x=-1;x<=1;x++)traverse.push(packet({x,z:-2,theme:p.theme,seed:p.seed,rules:geometryRules(p.rules),far:false}));
add('return',exportTiles(traverse,p));
// Keep the game importer's role, transform, fixture, motion capability and
// legacy-selection checks. Expand only the isolated trial's exact digest set.
const list=Object.values(pins).map(x=>x.sha256);
const anchor="manifest.id === '74d0528b124f07781d8883764dbd6ade07edfb98d5a102f3417eb23139fbe075'";
const plugin=`import base from './vite.config.ts';
export default env=>{
  if(env.mode!=='morphogenesis')throw Error('Trial only');
  const cfg=base(env);
  cfg.resolve.alias['#v2w-stream']=${JSON.stringify(path.resolve('stream/index.js'))};
  cfg.plugins.unshift({name:'v2w-static-regression',enforce:'pre',transform(src,id){
    if(!id.endsWith('/imports/motionCompatibility.ts'))return;
    const anchor=${JSON.stringify(anchor)};
    if(!src.includes(anchor))throw Error('Host authorization contract changed');
    return src.replace(anchor,'('+anchor+' || ${JSON.stringify(list)}.includes(manifest.id))');
  }});
  return cfg;
}`;
const dest=process.env.GEOGRAPHY==='2'?'dist-geo':'dist-v2w';
const config=path.join(root,'v2w-trial.config.mjs');
const revFile=path.join(root,'SOURCE_REVISION.json');
const initial=fs.readFileSync(revFile);
assert(!fs.existsSync(config));
fs.writeFileSync(config,plugin,{flag:'wx'});
try{
  fs.writeFileSync(revFile,JSON.stringify({...revision,dirty:true}));
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--mode','morphogenesis','--config','v2w-trial.config.mjs','--outDir',dest],{cwd:root,stdio:'inherit'});
  const host=JSON.parse(fs.readFileSync(path.join(root,dest,'build-info.json')));
  assert(host.dirty&&host.experiment==='morphogenesis');
  fs.writeFileSync(path.join(out,'pins.json'),JSON.stringify({host,motion,pins},null,2));
} finally{
  fs.writeFileSync(revFile,initial);
  fs.unlinkSync(config);
}
