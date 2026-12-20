// Run the frozen six tests against a separately installed Skimmer checkout.
// The original harness stays byte-for-byte at the reviewed producer revision.
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const [host, output, baseline, mode] = process.argv.slice(2);
assert(mode === undefined || mode === '--release', 'Unknown pin set');
assert(host && output && baseline, 'Supply host directory, new output JSON and original 870-probe JSON');
const read = file => readFileSync(file, 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const dir = new URL('../acceptance/morphogenesis-current/', import.meta.url);
const pin = JSON.parse(read(new URL(mode ? 'release.json' : 'stable.json',dir)));
const test = read(new URL('rc-joint.test.ts.txt',dir)).replaceAll('\r\n','\n');
assert.equal(digest(test),pin.harnessSha256);
assert.equal(digest(readFileSync(baseline)),pin.originalSha256);
assert.equal(digest(readFileSync(join(host,'vendor','v2w-stream-'+pin.stream+'.tgz'))),pin.streamSha256);
assert.equal(digest(readFileSync(join(host,'vendor','jielliuq-'+pin.version+'.tgz'))),pin.archiveSha256);
const installed = alias => resolve(host,'vendor',alias,'runtime','index.js').replaceAll('\\','/');
const paths = { '#v2w-stream':installed('v2w-stream-morph'), 'v2w-stream':installed('v2w-stream-morph'),
  'jielliuq-morph':installed('jielliuq-morph').replace('/runtime/index.js','/runtime/dist/index.js') };
const config = resolve(host,'vitest.morph.config.mjs');
const target = 'tests/unit/morphogenesis-frozen.test.ts';
const file = join(host,target);
const suite = test.replaceAll('0.6.0-rc.1',pin.version)
  .replace('48d3a7c32430becba52173e4f27e15e3e5f3ee686e1736e1976b433553f27953',pin.source)
  .replace('bbdaa73c77a456d3e3fba8cbce2ed4224ac1a9527ddd92692851096323391116',pin.archiveSha256);
const env = {...process.env,MORPH_PROBES:resolve(output)};
delete env.MORPH_COUNT;
writeFileSync(config,'export default '+JSON.stringify({resolve:{alias:paths}}),{flag:'wx'});
try {
  writeFileSync(file,suite,{flag:'wx'});
  try {
    execFileSync(process.execPath,['node_modules/vitest/vitest.mjs','run','--mode','morphogenesis',
      '--config',config,target],{cwd:host,stdio:'inherit',env});
  } finally { unlinkSync(file); }
} finally { unlinkSync(config); }
const result = JSON.parse(read(output)), reference = JSON.parse(read(baseline));
assert.equal(result.rows.length,870);
if (mode) {
  // Squash merges have a different commit ID. Require an identical tracked tree.
  const git = (...args) => execFileSync('git', args, {cwd:host, encoding:'utf8'}).trim();
  assert.equal(result.commit,git('rev-parse','HEAD'));
  assert.equal(git('rev-parse','HEAD^{tree}'),pin.hostTree);
  assert.equal(git('status','--porcelain','--untracked-files=no'),'');
} else {
  assert.equal(result.commit,pin.host);
}
assert.equal(result.version,pin.version);
assert.equal(result.source,pin.source);
assert.deepEqual(result.seeds,reference.seeds);
assert.deepEqual(result.rows,reference.rows);
console.log('870 complete probe rows match the RC baseline',digest(readFileSync(output)));
