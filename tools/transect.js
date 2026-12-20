import fs from 'node:fs';
import {makeProject} from '../src/project.js';
import {transect} from '../src/transect.js';
import {createHash} from 'node:crypto';
const [theme,seed,file]=process.argv.slice(2);
if(!file)throw Error('node tools/transect.js THEME UINT32 FILE.glb');
const bytes=transect(makeProject(theme,Number(seed)));
fs.writeFileSync(file,bytes,{flag:'wx'});
console.log(theme,seed,bytes.byteLength,createHash('sha256').update(bytes).digest('hex'));
