import {createHash} from 'node:crypto';
import {basename} from 'node:path';
import {boundedRead} from '../src/media.js';
import {depthViews} from '../src/depth-views.js';

const [file,...args]=process.argv.slice(2);
if(!file||args.length<2||args.length>14||args.length%2)throw Error(
  'node tools/depth-views.js ref.depth.json next.depth.json next.pairs.json [...]');
let remaining=96000000;
function readDepth(path){
  const bytes=boundedRead(path,Math.min(remaining,24000000));
  remaining-=bytes.length;
  const info={file:basename(path),sha256:createHash('sha256').update(bytes).digest('hex')};
  return {info,packet:JSON.parse(bytes.toString('utf8'))};
}
const reference=readDepth(file),others=[];
for(let i=0;i<args.length;i+=2)others.push({...readDepth(args[i]),
  registration:JSON.parse(boundedRead(args[i+1],64000).toString('utf8'))});
console.log(JSON.stringify(depthViews(reference,others)));
