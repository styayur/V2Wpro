// Side-by-side captures. Render the real source asset on the left and a
// separate capture of the selected workshop candidate on the right.
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {serve} from '../src/server.js';
const [dir='dist',shots='evidence/geogenesis/art']=process.argv.slice(2);
const server=await serve(dir);
const browser=await chromium.launch({channel:'chromium',args:process.env.D3D?['--use-angle=d3d11']:['--enable-unsafe-swiftshader']});
const {outputFiles}=await build({bundle:true,write:false,format:'iife',stdin:{resolveDir:process.cwd(),contents:`
  import * as T from 'three';
  import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
  window.renderSource=async()=>{
    const {scene}=await new GLTFLoader().loadAsync('/examples/district.glb');
    const world=new T.Scene(),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(714,440);world.background=new T.Color(0xc6dfdf);
    const sun=new T.DirectionalLight(0xffe7c7,2.7);sun.position.set(-500,610,130);
    const camera=new T.PerspectiveCamera(48,714/440,.5,3200);
    camera.position.set(280,397,269);camera.lookAt(0,60,-130);
    world.add(scene,new T.HemisphereLight(0xffffff,0xbb9988,2),sun);
    document.querySelector('section').append(renderer.domElement);
    renderer.render(world,camera);
  };`}});
try{
  for(const [key,ext] of [['meanders','jpg'],['reference','mp4'],['district','glb']]){
    const p=await browser.newPage({viewport:{width:1460,height:514}});
    await p.goto(server.url+'/guide.html');
    const url='/examples/'+key+'.'+ext;
    const media=ext==='jpg'?'<img src="'+url+'">':ext==='mp4'?'<video muted src="'+url+'"></video>':'';
    const target=fs.readFileSync(path.join(shots,key+'-agent.jpg')).toString('base64');
    await p.setContent('<style>body{margin:12px;display:flex;gap:8px;background:#f7f5eb;color:#214d44;font:17px system-ui}section{width:714px}header{margin:10px 3px 14px}video,img{width:714px;height:440px;object-fit:contain;background:#dae2d9}</style>'+
      '<section><header>01　素材　·　'+key+'.'+ext+'</header>'+media+'</section>'+
      '<section><header>02　程序生成　·　Geogenesis</header><img src="data:image/jpeg;base64,'+target+'"></section>');
    if(ext==='mp4')await p.evaluate(()=>new Promise(resolve=>{
      const v=document.querySelector('video');v.onseeked=()=>resolve();v.currentTime=.7;
    }));
    if(ext==='glb'){await p.addScriptTag({content:outputFiles[0].text});await p.evaluate(()=>window.renderSource())}
    await p.evaluate(()=>Promise.all(Array.from(document.images).map(i=>i.decode())));
    await p.screenshot({path:path.join(shots,key+'-comparison.jpg'),quality:91});
    await p.close();
  }
}finally{await browser.close();await server.close()}
