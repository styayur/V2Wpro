// Run only against a disposable, installed export of Skimmer. Never alter its
// dependency pins or production assets. Install the candidate into a sibling
// directory and bind it to the same import alias via a temporary Vitest config.
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const [host,motion,stream]=process.argv.slice(2).map(p=>resolve(p));
if(!host||!motion||!stream||existsSync(join(host,'.git'))||!existsSync(join(host,'SOURCE_REVISION.json')))
  throw Error('Use an isolated source archive of the downstream host');
const side=join(host,'cosmogenesis');
mkdirSync(side,{recursive:true});
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const pin=JSON.parse(readFileSync('acceptance/morphogenesis-current/release.json'));
if(hash(motion)!==pin.archiveSha256)throw Error('Expected the published Jielliuq archive');
const spec=readFileSync('acceptance/morphogenesis-current/rc-joint.test.ts.txt','utf8')
  .replace("expect(recipe).toBe('v2w-stream/1');", `expect(recipe).toBe('v2w-stream/1');
    const candidate=await import('../../cosmogenesis/stream/index.js');
    const binding=await import('#v2w-stream');
    expect(binding.generateTile).toBe(candidate.generateTile);
    expect(binding.parameters).toBeTypeOf('function');`)
  .replace("stream and motion dependencies',()=>", "stream and motion dependencies',async()=>")
  .replace("from 'v2w-stream'", "from '#v2w-stream'")
  .replace("from 'jielliuq-morph'","from '../../cosmogenesis/motion/dist/index.js'")
  .replace("readFileSync('vendor/'+file)","readFileSync('cosmogenesis/'+file)")
  .replace('jielliuq-0.6.0-rc.1.tgz','motion.tgz')
  .replace('v2w-stream-0.7.0-rc.7.tgz','stream.tgz')
  .replace('0.6.0-rc.1',pin.version)
  .replace('48d3a7c32430becba52173e4f27e15e3e5f3ee686e1736e1976b433553f27953',pin.source)
  .replace('bbdaa73c77a456d3e3fba8cbce2ed4224ac1a9527ddd92692851096323391116',hash(motion))
  .replace('098751c2e68d53f88fb6266bdeccbd80b563ed31a041e7834ebceb878df60e20',hash(stream))
  .replace('if(output) writeFileSync(output,','writeFileSync("cosmogenesis/routes.json",')
  .replace("execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()", "JSON.parse(readFileSync('SOURCE_REVISION.json','utf8')).sourceCommit");
for(const [name,archive] of Object.entries({motion,stream})){
  const dir=join(side,name);mkdirSync(dir,{recursive:true});
  copyFileSync(archive,dir+'.tgz');
  execFileSync('tar',['-xzf',archive,'--strip-components=1','-C',dir]);
  console.log(name,JSON.parse(readFileSync(join(dir,'package.json'))).version,hash(archive));
}
writeFileSync(join(host,'tests/unit/cosmogenesis.test.ts'),spec);
writeFileSync(join(host,'cosmo.config.mjs'),`import {resolve} from 'node:path';
export default {resolve:{alias:{'#v2w-stream':resolve('cosmogenesis/stream/index.js')}}};`);
execFileSync(process.execPath,['node_modules/vitest/vitest.mjs','run','--config','cosmo.config.mjs','tests/unit/cosmogenesis.test.ts'],{cwd:host,stdio:'inherit'});
