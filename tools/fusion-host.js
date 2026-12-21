// Lab build only. Work in a disposable detached Skimmer checkout at #142.
// The installed upstream packages, controls, clock, and BVH code stay intact.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readProject,geometryRules} from '../src/project.js';
import {verifySemantic} from '../src/semantic-study.js';

const [checkout,file,out]=process.argv.slice(2);
const host=fs.realpathSync(checkout),dest=path.resolve(out);
const git=(...args)=>execFileSync('git',args,{cwd:host,encoding:'utf8'}).trim();
assert.equal(git('rev-parse','--abbrev-ref','HEAD'),'HEAD');
assert.equal(git('rev-parse','HEAD'),'d570d292abc00c86909fa1c418d4f0b598fd2482');
assert(!git('status','--porcelain')&&!fs.existsSync(dest));
const bytes=fs.readFileSync(file),p=readProject(JSON.parse(bytes));
assert.deepEqual(verifySemantic(p).failures,[]);
const hash=a=>createHash('sha256').update(a).digest('hex');
const dir=path.join(host,'src/world'),source=path.join(dir,'integration.ts');
const original=fs.readFileSync(source,'utf8');
const sandbox=path.join(dir,'fusion-stream');
fs.mkdirSync(sandbox);
const files={};
for(const name of fs.readdirSync('stream').filter(f=>f.endsWith('.js'))){
  const data=fs.readFileSync(path.join('stream',name));
  files[name]=hash(data);
  fs.writeFileSync(path.join(sandbox,name),data);
}
const adapter=original.replace("'#v2w-integration/flight'","'./fusion-stream/flight.js'")
  .replace("const prefix =", 'const design='+JSON.stringify(geometryRules(p.rules))+';\nconst prefix =')
  .replace('flight.crossingSpawn(name, seed)','flight.crossingSpawn(name, seed, design)')
  .replace('flight.crossingTile(name, seed, x, z, far)','flight.crossingTile(name, seed, x, z, far, design)');
assert(adapter.includes('far, design)')&&adapter.includes('seed, design)'));
fs.writeFileSync(source,adapter);
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--outDir',dest],{cwd:host,stdio:'inherit'});
const meta=path.join(dest,'build-info.json');
const info=JSON.parse(fs.readFileSync(meta));
assert(info.dirty);
fs.writeFileSync(meta,JSON.stringify({...info,experiment:'semantic-fusion',project:hash(bytes),
  stream:files,adapter:hash(adapter),buildURLScope:'isolated only, v2w091 transport'},null,2));
