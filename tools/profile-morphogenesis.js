import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const [host,mesh,output]=process.argv.slice(2);
assert(host&&mesh&&output,'Supply host directory, original issue96.glb and output path');
const profile=readFileSync(new URL('../acceptance/morphogenesis-current/profile.test.ts.txt',import.meta.url));
const target='tests/unit/morph-profile.test.ts';
const file=resolve(host,target),config=resolve(host,'vitest.profile.config.mjs');
const alias={'#v2w-stream':resolve(host,'vendor/v2w-stream-morph/runtime/index.js').replaceAll('\\','/')};
writeFileSync(config,'export default '+JSON.stringify({resolve:{alias}}),{flag:'wx'});
try {
  writeFileSync(file,profile,{flag:'wx'});
  try {
    execFileSync(process.execPath,['node_modules/vitest/vitest.mjs','run','--mode','morphogenesis',
      '--config',config,target,'tests/unit/morphBoundary.test.ts'],{cwd:host,stdio:'inherit',
      env:{...process.env,ISSUE96_GLB:resolve(mesh),MORPH_PROFILE:resolve(output)}});
  } finally {unlinkSync(file);}
} finally {unlinkSync(config);}
