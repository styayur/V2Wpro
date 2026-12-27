import {depthScene} from './depth-scene.js';
import {fuse} from './fusion.js';
import {statSync} from 'node:fs';
export function analyzeFiles(files,seed=8131,{signal}={}){
  if(!Array.isArray(files)||!files.length||files.length>6||
    files.reduce((s,f)=>s+statSync(f).size,0)>96000000)throw Error('Input budget');
  return fuse(files.map(file=>{signal?.throwIfAborted();return analyzeFile(file,seed,true)}));
}
import {migrate,brief} from './semantic.js';
import {inspectFrame,structure,photograph,film} from './observations.js';
import {spawnSync} from 'node:child_process';
import {basename,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {boundedRead,read} from './media.js';
import {frameSize,observe,scene,readScene,addBuilding,addImage,addFilm,addBrief} from './vision.js';
const kinds=new Map(Object.entries({'.jpg':'jpeg_pipe','.jpeg':'jpeg_pipe','.png':'png_pipe','.webp':'webp_pipe',
  '.mp4':'mov','.mov':'mov','.webm':'matroska'}));
export function analyzeFile(file,seed=8131,semantic=false){
  const ext=extname(file).toLowerCase();
  if(semantic&&/\.depth\.json$/i.test(file)){
    const bytes=boundedRead(file,24000000);
    return depthScene(JSON.parse(bytes.toString('utf8')),{file:basename(file),
      sha256:createHash('sha256').update(bytes).digest('hex')},seed);
  }
  if(ext==='.json')return semantic?migrate(read(file)):readScene(read(file));
  const bytes=boundedRead(file,64000000);
  const info={file:basename(file),sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};
  const g=scene(seed);
  if(ext==='.glb')return semantic?structure(bytes,info,seed):addBuilding(g,bytes,info);
  if(ext==='.txt'){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(!semantic)return addBrief(g,text,info);
    const d=brief(text,seed);Object.assign(d.sources[0],info);return d;
  }
  if(!kinds.has(ext))throw Error('Unsupported input');
  const format=kinds.get(ext),video=!format.endsWith('_pipe');
  const [w,h]=frameSize,len=w*h*3;
  const proc=spawnSync(process.env.FFMPEG||'ffmpeg',['-nostdin','-loglevel','error','-protocol_whitelist','pipe',
    '-f',format,'-max_pixels','16777216','-threads','2','-t',semantic?'36':'9','-i','pipe:0','-map','0:v:0',
    '-vf',(video?'fps=4,':'')+'scale='+w+':'+h+':flags=area','-frames:v',video?(semantic?'144':'36'):'1','-threads','1',
    '-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:bytes,windowsHide:true,timeout:30000,maxBuffer:semantic?5e6:2e6});
  if(proc.status!==0||!proc.stdout?.length||proc.stdout.length%len)throw Error('Decode failed · '+(proc.error??proc.stderr?.toString().slice(0,240)));
  const samples=[];
  for(let k=0;k<proc.stdout.length;k+=len)samples.push((semantic?inspectFrame:observe)(proc.stdout.subarray(k,k+len),k/len/4));
  if(semantic){
    if(!video)return photograph(samples[0],info,seed);
    try{return film(samples,info,seed)}
    catch(error){
      if(!error.message.startsWith('Insufficient coherent shots'))throw error;
      const legacy=analyzeFile(file,seed);
      const doc=migrate(legacy);
      doc.measurements=[{fallback:'v2w-scene/1 perspective gates',reason:error.message}];
      return doc;
    }
  }
  return video?addFilm(g,samples,info):addImage(g,samples[0],info);
}
