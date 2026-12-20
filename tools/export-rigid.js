import {writeFileSync} from 'node:fs';
import {migrationDeck} from '../src/rigid-exchange.js';
const [file,seed='8131']=process.argv.slice(2);
if(!file)throw Error('node tools/export-rigid.js output.json [seed]');
writeFileSync(file,JSON.stringify(migrationDeck(Number(seed)))+'\n');
