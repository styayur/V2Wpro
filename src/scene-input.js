import {spawnSync} from 'node:child_process';
import {basename,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {boundedRead,read} from './media.js';
import {frameSize,observe,scene,readScene,addBuilding,addImage,addFilm,addBrief} from './vision.js';
const kinds=new Map(Object.entries({'.jpg':'jpeg_pipe','.jpeg':'jpeg_pipe','.png':'png_pipe','.webp':'webp_pipe',
  '.mp4':'mov','.mov':'mov','.webm':'matroska'}));
export function analyzeFile(file,seed=8131){
  const ext=extname(file).toLowerCase();
  if(ext==='.json')return readScene(read(file));
  const bytes=boundedRead(file,64000000);
  const info={file:basename(file),sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};
  const g=scene(seed);
  if(ext==='.glb')return addBuilding(g,bytes,info);
  if(ext==='.txt')return addBrief(g,new TextDecoder('utf-8',{fatal:true}).decode(bytes),info);
  if(!kinds.has(ext))throw Error('Unsupported input');
  const format=kinds.get(ext),video=!format.endsWith('_pipe');
  const [w,h]=frameSize,len=w*h*3;
  const proc=spawnSync(process.env.FFMPEG||'ffmpeg',['-nostdin','-loglevel','error','-protocol_whitelist','pipe',
    '-f',format,'-max_pixels','16777216','-threads','2','-t','9','-i','pipe:0','-map','0:v:0',
    '-vf',(video?'fps=4,':'')+'scale='+w+':'+h+':flags=area','-frames:v',video?'36':'1','-threads','1',
    '-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:bytes,windowsHide:true,timeout:30000,maxBuffer:2e6});
  if(proc.status!==0||!proc.stdout?.length||proc.stdout.length%len)throw Error('Decode failed · '+(proc.error??proc.stderr?.toString().slice(0,240)));
  const samples=[];
  for(let k=0;k<proc.stdout.length;k+=len)samples.push(observe(proc.stdout.subarray(k,k+len),k/len/4));
  return video?addFilm(g,samples,info):addImage(g,samples[0],info);
}
