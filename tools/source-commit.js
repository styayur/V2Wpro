import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
// Git substitutes this token only when exporting a named commit. An archive
// unpacked inside an unrelated checkout must not inherit the parent's SHA.
const archive='$Format:%H$';
export function sourceCommit(){
  const id=existsSync(new URL('../.git',import.meta.url))
    ?execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim():archive;
  if(!/^[0-9a-f]{40}$/.test(id))throw Error('Build from a Git checkout or its commit-stamped source archive.');
  if(process.env.GITHUB_SHA&&process.env.GITHUB_SHA!==id)throw Error('Checkout SHA differs from Actions SHA');
  return id;
}
