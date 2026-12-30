import {atmosphereAt,reviseAtlas} from '../stream/memory.js';
import {isCosmos,cosmosThemes,cosmosSpawn,cosmosPath} from '../stream/cosmos.js';
import {createTerrainWorker} from './worker-url.js';
import {dirtyTiles,tileDigest} from '../src/incremental.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {size,streamSpawn,themes,tideway,isGeo,geoThemes,geoPose,stage} from '../stream/index.js';
import {geometryRules} from '../src/project.js';
import {exportTiles} from '../src/landscape.js';
import {coordinatesPerGroup,outside} from '../src/tile-index.js';
import {direction,steer} from './flight.js';

const v=(...args)=>new T.Vector3(...args);
const palette=[
  [0xffecda,0x3d95d6,0x315e73,0xffe2bb],
  [0xffdbdf,0x715db6,0x43344f,0xffdab6],
  [0xffe3b8,0x529eb6,0x244559,0xffeabe],
  [0xffedcf,0x467fa6,0x273843,0xffe3bb],
  [0xffe2bb,0x377d95,0x263448,0xffddb3],
  [0xffd5b8,0x548db1,0x243c48,0xffd5ae],
  [0xefe9d8,0x2c89b8,0x165468,0xffe8c4],
  [0xffc6a0,0x586d99,0x483d54,0xffbe8e]
];
const key=(x,z)=>x+','+z;
const coord=n=>Math.floor(n/size);
const nearRadius=1, farRadius=4;

function atmosphere(scene) {
  const sky=new T.Mesh(new T.SphereGeometry(2100,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{high:{value:new T.Color()},low:{value:new T.Color()}},
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 high,low; varying vec3 dir;
      void main(){
        vec3 ray=normalize(dir);
        float sun=max(0.,dot(ray,normalize(vec3(-.67,.36,-.71))));
        vec3 light=mix(low,high,smoothstep(-.115,.355,ray.y));
        light+=vec3(1.,.77,.46)*(.32*pow(sun,14.)+1.4*smoothstep(.9986,.99885,sun));
        gl_FragColor=vec4(light,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=2;
  const water=new T.Mesh(new T.PlaneGeometry(3500,3500),new T.MeshPhongMaterial({
    side:T.DoubleSide,transparent:true,opacity:.73,shininess:70,depthWrite:false
  }));
  water.rotation.x=-Math.PI/2;
  // Perturb the reflected light only. The water level used by the inspector
  // and the intersection with the valley walls stay geometrically flat.
  water.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 surface;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsurface=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 surface;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',
      `float wave=sin(surface.x*.54+sin(surface.z*.28))*sin(surface.z*.82)+.6*sin(surface.z*1.39+surface.x*.38);
       normal=normalize(normal+.12*vec3(wave,wave*.6,0.));`);
  };
  const sun=new T.DirectionalLight(0xffe2bd,1.8);
  sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-185,right:185,top:185,bottom:-185,near:.5,far:1150});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00024;sun.shadow.normalBias=.18;
  sun.shadow.autoUpdate=false;
  const target=sun.target;
  const light=new T.HemisphereLight(0xfff9ee,0xb49ab6,1.57);
  scene.fog=new T.FogExp2(0xffebd8,.0018);
  scene.add(light,sun,target,sky,water);
  return (world,camera,mode,focus,refresh)=>{
    const geo=isGeo(world.theme),coast=isCosmos(world.theme),i=coast?5+cosmosThemes.indexOf(world.theme):geo?3+geoThemes.indexOf(world.theme):themes.indexOf(world.theme),r=world.rules;
    const [horizon,zenith,depth,warm]=palette[i];
    const inside=geo?T.MathUtils.smoothstep(camera.position.y,20,76):i===2?T.MathUtils.smoothstep(camera.position.y,194,338):1;
    if(refresh){
      target.position.copy(focus);
      sun.position.copy(focus).add(v(-265,470,-310));
      sun.shadow.needsUpdate=true;
    }
    const distance=mode==='overview'||mode==='section';
    const {low,high}=sky.material.uniforms;
    low.value.setHex(depth).lerp(new T.Color(horizon),distance?1:inside);
    high.value.setHex(zenith); sky.position.copy(camera.position);
    const air=world.atlas?atmosphereAt(world.atlas,focus.x,focus.z):null;
    if(air){
      const shade=new T.Color(air.warmth<0?0x6894cc:0xff9840);
      low.value.lerp(shade,Math.abs(air.warmth)*.64).lerp(new T.Color(0x7991ad),air.storm*.55);
      high.value.lerp(new T.Color(0x3e5579),air.storm*.6);
    }
    scene.fog.color.copy(low.value);
    scene.fog.density=(geo?(distance?.00078:.0034-.00225*inside):distance?.0011:i===2?.0038-.0018*inside:.00186)*r.mist*(air?.mist??1);
    water.visible=!geo&&!coast;
    water.position.set(camera.position.x,coast?0:geo?stage(camera.position.z):(i===2?-17:i===0?-460:-558)+r.water,camera.position.z);
    water.material.color.setHex(i===1?0x8a82df:0x269ca0);
    light.intensity=(geo?2.46-.93*inside:i===2?2.3:1.24)*r.sunlight;
    sun.color.setHex(warm);sun.intensity=2.04*r.sunlight;
    if(air){
      light.intensity*=1-.18*air.storm;
      sun.color.lerp(new T.Color(air.warmth<0?0x90cfff:0xff9d5d),Math.abs(air.warmth));
      sun.intensity*=1-.55*air.storm;
    }
  };
}

export function streamView(canvas,events) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
  const software=!!debug&&/swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  let quality='auto',scale=software?.65:1,slow=0,stable=0,lost=false,disposed=false;
  const pool=[];
  const stats={frames:0,loaded:0,unloaded:0,bytes:0,peakBytes:0,hits:0,stalls:0,dt:[],pending:0,
    software,quality,scale,reused:0,pooledBytes:0,contextRestores:0,workerRestarts:0,groupBytes:0,skippedGroups:0};
  function resolution(){
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6)*scale);
    stats.scale=scale;
    stats.quality=quality;
  }
  resolution();
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.32,2600);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=2;orbit.maxDistance=880;orbit.screenSpacePanning=true;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const light=atmosphere(scene);
  const water=scene.children.find(o=>o.geometry?.type==='PlaneGeometry');
  const clip=new T.Plane(v(0,-1,0),240);
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,flatShading:true,vertexColors:true,roughness:.83});
  const river=new T.MeshPhongMaterial({color:0x179eac,emissive:0x0d383c,shininess:24,specular:0x254a44,side:T.DoubleSide});
  river.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 worldV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nworldV = (modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 worldV;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nnormal=normalize(normal+.046*vec3(sin(worldV.z*.89+worldV.x*.29+sin(worldV.x*.21)*4.),0.,sin(worldV.x*.37+worldV.z*.75+cos(worldV.z*.45))));');
  };
  const wire=new T.MeshBasicMaterial({wireframe:true,color:0x3ee2da,transparent:true,opacity:.55});
  const layers={semantic:false,render:true,collision:false,routes:false,bounds:false,tunnels:false,clearance:false};

  const keys=new Set(),tiles=new Map(),wanted=new Map(),workers=[];
  let refreshIds=new Set();
  const staged=new Map();
  stats.worker={count:0,totalMs:0,maxMs:0,stale:0};
  const overlay=new T.Group();scene.add(overlay);
  const marker=new T.Mesh(new T.SphereGeometry(1.2,12,8),new T.MeshBasicMaterial({color:0xffda5a,depthTest:false}));
  marker.visible=false;marker.renderOrder=5;scene.add(marker);
  let project,mode,center='',generation=0,queue=[],lastTime=0,drag,dirty=1,frame,selected;
  let pendingHome=false, lastOverlay=false,shadowDirty=true;
  const flight=()=>['flight','surface','lower'].includes(mode);
  const wake=()=>{if(!frame&&!disposed&&!lost)frame=requestAnimationFrame(animate)};
  const redraw=()=>{dirty=2;wake()};
  function changeQuality(next){
    if(!['auto','full','economy'].includes(next))throw Error('Quality');
    quality=next;
    slow=stable=0;scale=next==='economy'||(next==='auto'&&software)?.65:1;
    resolution();redraw();
  }
  function contextLost(e){
    e.preventDefault();lastTime=0;lost=true;cancelAnimationFrame(frame);frame=undefined;clearKeys();
  }
  function restored(){
    lost=false;stats.contextRestores++;shadowDirty=true;lastOverlay=true;
    resize();redraw();
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  canvas.addEventListener('webglcontextrestored',restored);
  orbit.addEventListener('change',()=>{redraw();if(project)stream()});
  const clearKeys=()=>{keys.clear();drag=null};
  function clearTile(id){
    const {mesh,tile,proxy}=tiles.get(id);
    if(tile.liquid)stats.bytes-=tile.liquid.byteLength;
    scene.remove(mesh,proxy);
    const bytes=tile.positions.byteLength+tile.colors.byteLength;
    // Keep at most four exact-size GPU allocations. Never expose trailing
    // capacity as invisible collision triangles or as part of a GLB.
    if(pool.length>=4||bytes+stats.pooledBytes>2097152)mesh.geometry.dispose();
    else {pool.push(mesh.geometry);stats.pooledBytes+=bytes}
    stats.bytes-=bytes;stats.groupBytes-=tile.groups.byteLength;
    tiles.delete(id);stats.unloaded++;
  }
  function insert(tile){
    const {x,z,positions,colors}=tile,id=key(x,z);
    if(tiles.has(id))clearTile(id);
    const index=pool.findIndex(g=>g.attributes.position.array.length===positions.length);
    const g=index<0?new T.BufferGeometry():pool.splice(index,1)[0];
    if(index<0){
      g.setAttribute('position',new T.BufferAttribute(positions,3));
      g.setAttribute('color',new T.BufferAttribute(colors,3));
      if(pool.length===4){
        const old=pool.shift();stats.pooledBytes-=old.attributes.position.array.byteLength*2;old.dispose();
      }
    }else{
      g.attributes.position.array=positions;g.attributes.position.needsUpdate=true;
      g.attributes.color.array=colors;g.attributes.color.needsUpdate=true;
      stats.pooledBytes-=positions.byteLength+colors.byteLength;stats.reused++;
    }
    g.boundingBox=new T.Box3(v().fromArray(tile.box),v().fromArray(tile.box,3));
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
    stats.groupBytes+=tile.groups.byteLength;
    const mesh=new T.Mesh(g,material),proxy=new T.Mesh(g,wire);
    mesh.position.set(x*size,0,z*size);proxy.position.copy(mesh.position);
    mesh.visible=layers.render;proxy.visible=layers.collision&&!tile.far;
    mesh.castShadow=!tile.far;mesh.receiveShadow=!tile.far;
    mesh.userData.id=id;scene.add(mesh,proxy);mesh.updateMatrixWorld();
    if(tile.liquid)stats.bytes+=tile.liquid.byteLength;
    tiles.set(id,{tile,mesh,proxy});
    stats.bytes+=positions.byteLength+colors.byteLength;
    stats.peakBytes=Math.max(stats.peakBytes,stats.bytes);stats.loaded++;
    lastOverlay=true;if(!tile.far)shadowDirty=true;redraw();
  }
  function dispatch(){
    for(const slot of workers){
      if(slot.job||!queue.length)continue;
      const job=queue.shift();slot.job=job;
      // A stalled decoder or terminated worker may never emit an error.
      slot.deadline=setTimeout(()=>slot.fail('Terrain timeout'),15000);
      slot.worker.postMessage({...job,atlas:project.atlas,generator:project.generator,seed:project.seed,theme:project.theme,rules:geometryRules(project.rules)});
    }
    if(!queue.length&&!workers.some(w=>w.job)&&refreshIds.size&&!stats.lastFailure){
      // Swap edited display and collider buffers in the same browser task.
      for(const [id,t] of staged)if(wanted.get(id)===t.far)insert(t);
      staged.clear();refreshIds.clear();
    }
    stats.pending=queue.length+workers.filter(w=>w.job).length;
    stats.tiles=tiles.size;
    stats.near=[...tiles.values()].filter(t=>!t.tile.far).length;
    events.progress(stats.pending,wanted.size,pendingHome);
    if(!stats.pending){pendingHome=false;redraw()}
  }
  function launchWorker(){
    const worker=createTerrainWorker();
    const slot={worker};workers.push(slot);
    worker.onerror=e=>{e.preventDefault();slot.fail(e.message)};
    worker.onmessageerror=()=>slot.fail('Terrain message error');
    slot.fail=message=>{
      clearTimeout(slot.deadline);
      if(!workers.includes(slot)||disposed)return;
      slot.job=null;
      worker.terminate();
      workers.splice(workers.indexOf(slot),1);
      if(!disposed&&stats.workerRestarts<2){
        stats.workerRestarts++;launchWorker();
      }else events.error(message||'Terrain worker failed');
      if(workers.length&&!disposed){center='';stream()}
      else {stats.lastFailure='worker';stats.pending=wanted.size;events.progress(0,0,false)}
    };
    worker.onmessage=({data})=>{
      if(disposed||!workers.includes(slot)||!slot.job)return;
      const {id,far,epoch,x,z}=slot.job;
      if(data?.id!==id||data?.epoch!==epoch||(!data.error&&
          (data.tile?.x!==x||data.tile.z!==z||data.tile.far!==far||
           !(data.tile.positions instanceof Float32Array)||!data.tile.positions.length||
           data.tile.positions.length%9||data.tile.colors?.length!==data.tile.positions.length||
           !(data.tile.colors instanceof Float32Array)||!(data.tile.groups instanceof Float32Array)||
           data.tile.groups.length!==6*(far?1:Math.ceil(data.tile.positions.length/coordinatesPerGroup))||
           !Array.isArray(data.tile.box)||data.tile.box.length!==6||!data.tile.box.every(Number.isFinite)||
           !Number.isFinite(data.ms)||data.ms<0))){
        slot.fail('Invalid terrain reply');return;
      }
      clearTimeout(slot.deadline);slot.job=null;
      if(epoch===generation&&wanted.get(id)===far){
        if(data.error){
          events.error(data.error);
          stats.lastFailure=id;
        }else{
          const w=stats.worker;w.count++;w.totalMs+=data.ms;w.maxMs=Math.max(w.maxMs,data.ms);
          if(refreshIds.has(id))staged.set(id,data.tile);else insert(data.tile);
        }
      }else stats.worker.stale++;
      dispatch();
    };
  }
  launchWorker();launchWorker();
  function stream(){
    const focus=flight()?camera.position:orbit.target;
    const cx=coord(focus.x),cz=coord(focus.z);
    if(center===key(cx,cz))return;
    center=key(cx,cz);queue=[];wanted.clear();
    for(let dx=-farRadius;dx<=farRadius;dx++)for(let dz=-farRadius;dz<=farRadius;dz++){
      const x=cx+dx,z=cz+dz,id=key(x,z),far=Math.max(Math.abs(dx),Math.abs(dz))>nearRadius;
      wanted.set(id,far);
      if((!refreshIds.has(id)&&tiles.get(id)?.tile.far===far)||staged.get(id)?.far===far||workers.some(s=>s.job?.id===id&&s.job.epoch===generation&&s.job.far===far))continue;
      queue.push({x,z,id,far,epoch:generation,priority:(far?100:0)+dx*dx+dz*dz});
    }
    queue.sort((a,b)=>a.priority-b.priority);
    for(const id of tiles.keys())if(!wanted.has(id))clearTile(id);
    if(selected&&!tiles.has(selected.key))select(null);
    lastOverlay=true;dispatch();
  }

  function change(next,reset=false){
    const rebuild=!project||project.generator!==next.generator||project.theme!==next.theme||project.seed!==next.seed||
      JSON.stringify(project.atlas?.styles)!==JSON.stringify(next.atlas?.styles)||
      JSON.stringify(geometryRules(project.rules))!==JSON.stringify(geometryRules(next.rules));
    const changed=rebuild?dirtyTiles(project,next):undefined;
    project=next;
    const tint=project.rules.warmth;
    material.color.setRGB(1+tint*.52,1,1-tint*.62);
    if(rebuild){
      generation++;center='';pendingHome=true;stats.lastFailure=null;select(null);
      staged.clear();
      refreshIds=changed?new Set([...refreshIds,...changed].filter(id=>tiles.has(id))):new Set();
      stats.rebuild={epoch:generation,local:!!changed,tiles:changed?[...refreshIds]:[...tiles.keys()]};
      if(!changed)for(const id of tiles.keys())clearTile(id);
    }
    if(reset)accumulated=0;
    if(reset)pose(project.view?.mode??'orbit',project.view);
    else {stream();redraw();lastOverlay=true}
  }
  function pose(next,saved){
    const {theme,seed}=project,cave=theme===themes[2];
    const geo=isGeo(theme);
    const coast=isCosmos(theme),rules=geometryRules(project.rules);
    const {x,y,z}=coast?cosmosSpawn(theme,seed,rules).position:geo?{x:110,y:360,z:185}:streamSpawn(theme,seed).position;
    const look=v(110,cave?159:y-5,80);
    shadowDirty=true;mode=next;orbit.enabled=!flight();clearKeys();
    if(saved){
      camera.position.fromArray(saved.position);look.fromArray(saved.target);clip.constant=saved.cut;
    }else if(next==='detail'&&selected){
      look.copy(selected.point);camera.position.copy(look).add(v(26,18,26));
    }else if(coast){
      const path=cosmosPath(theme,seed,rules);
      look.set(110,26,28);
      if(next==='flight'){camera.position.set(x,y,z);look.set(x,y,z-60)}
      else if(next==='lower'){camera.position.set(56,6,180);look.set(56,7,15)}
      else if(next==='surface'){camera.position.set(...path(-270));look.set(...path(-360))}
      else if(next==='overview')camera.position.set(124,782,206);
      else if(next==='section'){camera.position.set(326,167,140);clip.constant=43}
      else camera.position.set(223,123,267);
    }else if(geo){
      const p=geoPose(theme,seed,geometryRules(project.rules),next);
      camera.position.fromArray(p.position);look.fromArray(p.target);clip.constant=p.cut;
    }else if(next==='overview'){
      look.y=cave?330:90;camera.position.copy(look).add(v(15,770,90));
    }else if(next==='section'){
      look.y=cave?132:-120;camera.position.copy(look).add(v(356,310,405));clip.constant=cave?245:92;
    }else if(next==='flight'){
      camera.position.set(x,y,z);look.set(x,y-1,z-80);
    }else if(next==='lower'&&!cave){
      const bed=tideway(theme,seed,geometryRules(project.rules)),axis=bed.axis(0,-550);
      look.set(axis,bed.level+61,-550);camera.position.set(axis,bed.level+72,-410);
      if(theme===themes[1]){look.set(-550,bed.level+61,axis);camera.position.set(-410,bed.level+72,axis)}
    }else if(next==='lower'){
      camera.position.set(x,137,196);look.set(110,126,-24);
    }else if(next==='surface'&&cave){
      camera.position.set(142,545,229);look.set(110,323,88);
    }else if(next==='surface'){
      camera.position.set(x,y+51,z+12);look.set(x,y-5,-20);
    }else if(cave){
      camera.position.set(89,171,218);look.set(132,148,15);
    }else if(theme===themes[0]){
      camera.position.set(40,y+49,210);look.set(110,y+30,55);
    }else{
      camera.position.set(212,201,264);look.set(102,112,57);
    }
    orbit.target.copy(look);camera.lookAt(look);camera.rotation.order='YXZ';
    if(orbit.enabled)orbit.update();
    renderer.clippingPlanes=mode==='section'?[clip]:[];
    stream();redraw();events.mode(mode);
  }
  function view(){
    return {mode,position:camera.position.toArray(),cut:clip.constant,
      target:(flight()?camera.getWorldDirection(v()).multiplyScalar(60).add(camera.position):orbit.target).toArray()};
  }

  // Only authoritative triangles enter proximity tests. Take samples at most
  // one body radius apart and use a conservative intermediate sphere bound.
  function nearest(point,limit){
    const tri=new T.Triangle(),out=v(),local=v();
    let min=limit*limit;
    for(const {tile,mesh} of tiles.values()){
      local.copy(point).sub(mesh.position);
      if(tile.far||mesh.geometry.boundingBox.distanceToPoint(local)>limit)continue;
      const a=tile.positions;
      for(let k=0,start=0;start<a.length;k+=6,start+=coordinatesPerGroup){
        if(outside(tile.groups,k,local,limit)){stats.skippedGroups++;continue}
        const stop=Math.min(a.length,start+coordinatesPerGroup);
        for(let i=start;i<stop;i+=9){
        if(Math.min(a[i],a[i+3],a[i+6])>local.x+limit||Math.max(a[i],a[i+3],a[i+6])<local.x-limit||
           Math.min(a[i+2],a[i+5],a[i+8])>local.z+limit||Math.max(a[i+2],a[i+5],a[i+8])<local.z-limit)continue;
        tri.a.fromArray(a,i);tri.b.fromArray(a,i+3);tri.c.fromArray(a,i+6);
          tri.closestPointToPoint(local,out);min=Math.min(min,local.distanceToSquared(out));
        }
      }
    }
    return Math.sqrt(min);
  }
  function travel(offset){
    if(refreshIds.size||stats.lastFailure)return;
    const length=offset.length(),p=camera.position,r=project.rules.radius;
    const n=Math.max(1,Math.ceil(length/r)),step=offset.divideScalar(n),bound=r+length/(2*n);
    for(let i=0;i<n;i++){
      const b=p.clone().add(step),mid=p.clone().lerp(b,.5);
      for(const x of [coord(mid.x-bound),coord(mid.x+bound)])for(const z of [coord(mid.z-bound),coord(mid.z+bound)]){
        if(tiles.get(key(x,z))?.tile.far!==false){stats.stalls++;return}
      }
      if(nearest(mid,bound+.01)<=bound){stats.hits++;return}
      p.copy(b);redraw();
    }
  }
  function select(hit){
    selected=hit;marker.visible=!!hit;
    if(hit)marker.position.copy(hit.point);
    redraw();
  }
  function pick(x,y){
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);
    const hit=ray.intersectObjects([...tiles.values()].map(t=>t.mesh),false)
      .find(h=>mode!=='section'||h.point.y<=clip.constant);
    if(!hit){select(null);return}
    const id=hit.object.userData.id,{tile}=tiles.get(id),vertex=hit.faceIndex*3;
    const span=tile.spans.find(s=>s.first<=vertex&&vertex<s.end);
    select({key:id,point:hit.point,face:hit.faceIndex,far:tile.far,layout:tile.layout,fingerprint:tile.fingerprint,
      id:span?.id??[project.theme,project.seed,tile.layout,id].join('.'),rule:span?.id.split('.')[2]??tile.layout});
    return selected;
  }

  // One draw for the clipped water skin. Use a local origin so the GPU
  // retains short-distance precision even a long way from the home basin.
  let rivers,waterBytes=0;
  function batchWater(){
    const wet=[...tiles.values()].filter(t=>t.tile.liquid?.length);
    if(!wet.length){
      if(rivers){scene.remove(rivers);rivers.geometry.dispose();rivers=null;stats.bytes-=waterBytes;waterBytes=0}
      return;
    }
    const len=wet.reduce((n,t)=>n+t.tile.liquid.length,0);
    if(!rivers||rivers.geometry.attributes.position.array.length<len){
      if(rivers){scene.remove(rivers);rivers.geometry.dispose();stats.bytes-=waterBytes}
      const geom=new T.BufferGeometry(),capacity=9*Math.ceil(len/9216)*1024;
      const positions=new Float32Array(capacity),normals=new Float32Array(capacity);
      for(let i=1;i<capacity;i+=3)normals[i]=1;
      geom.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
      geom.setAttribute('normal',new T.BufferAttribute(normals,3));
      rivers=new T.Mesh(geom,river);rivers.frustumCulled=false;rivers.receiveShadow=true;
      waterBytes=capacity*8;stats.bytes+=waterBytes;stats.peakBytes=Math.max(stats.bytes,stats.peakBytes);
      scene.add(rivers);
    }
    const origin=rivers.position.copy(wet[0].mesh.position),g=rivers.geometry;
    const p=g.attributes.position;
    let i=0;
    for(const {tile,mesh} of wet){
      const a=tile.liquid,dx=mesh.position.x-origin.x,dz=mesh.position.z-origin.z;
      for(let k=0;k<a.length;k+=3){p.array[i++]=a[k]+dx;p.array[i++]=a[k+1];p.array[i++]=a[k+2]+dz}
    }
    p.clearUpdateRanges();p.addUpdateRange(0,len);p.needsUpdate=true;
    g.setDrawRange(0,len/3);rivers.visible=layers.render;
  }
  function overlayLines(){
    batchWater();
    for(const item of [...overlay.children]){overlay.remove(item);item.traverse(n=>{n.geometry?.dispose();n.material?.dispose()});if(item.isInstancedMesh)item.dispose()}
    const paths=[],tunnels=[],spheres=[];
    if(layers.semantic){
      const doc=project.sources.find(s=>s.kind==='semantic')?.graph;
      const centers=new Map();
      for(const n of doc?.objects??[]){
        const [x,,z]=n.position,tile=tiles.get(key(coord(x),coord(z)))?.tile;
        if(!tile)continue;
        const span=tile.spans.find(s=>s.id.endsWith('.anchor.'+n.id));
        let y=stage(z);
        if(span)for(let i=span.first;i<span.end;i++)y=Math.max(y,tile.positions[3*i+1]);
        const pos=v(x,y+6,z);centers.set(n.id,pos);spheres.push(pos);
      }
      for(const e of doc?.relations??[])if(centers.has(e.from)&&centers.has(e.to)){
        const a=centers.get(e.from),b=centers.get(e.to),dir=b.clone().sub(a);
        if(dir.length()<1)continue;
        const len=dir.length(),arrow=new T.ArrowHelper(dir.normalize(),a,len,0xfceaa1,Math.min(8,len*.25),4);
        arrow.traverse(n=>{if(n.material){n.material.depthTest=false;n.renderOrder=6}});
        overlay.add(arrow);
      }
    }
    for(const {tile,mesh,proxy} of tiles.values()){
      mesh.visible=layers.render;proxy.visible=!tile.far&&layers.collision;
      if(tile.far||!(layers.bounds||layers.routes||layers.clearance||layers.tunnels))continue;
      if(layers.bounds){
        const box=new T.Box3(v(tile.x*size,-660,tile.z*size),v((tile.x+1)*size,520,(tile.z+1)*size));
        overlay.add(new T.Box3Helper(box,0xff9035));
      }
      if(tile.trace){
        for(const part of tile.trace){
          if(!part.kind)continue;
          const a=v(...part.a),b=v(...part.b);
          if(layers[part.kind])(part.kind==='routes'?paths:tunnels).push(a,b);
          if(layers.clearance)spheres.push(a);
        }
        continue;
      }
      const hints=tile.hints.map(h=>v().copy(h.position));
      const count=project.theme===themes[1]?6:4;
      const first=tile.hints.findIndex(h=>h.kind==='socket');
      const spine=hints.slice(first,first+count);
      const next=tiles.get(key(tile.x,tile.z+1))?.tile.hints.find(h=>h.kind==='socket');
      if(next)spine.push(v().copy(next.position));
      for(let i=1;i<spine.length;i++){
        if(layers.routes)paths.push(spine[i-1],spine[i]);
        if(layers.tunnels&&project.theme===themes[2])tunnels.push(spine[i-1],spine[i]);
      }
      if(layers.tunnels){
        for(const p of hints){
          if(project.theme===themes[2]&&p.y>300)tunnels.push(p,v(p.x,135,p.z));
          else if(p.y< -320)tunnels.push(p.clone().add(v(0,-16,0)),p.clone().add(v(0,18,0)));
        }
      }
      if(layers.clearance)for(const p of spine)spheres.push(p);
    }
    for(const [points,color] of [[paths,0xffcf38],[tunnels,0x48faff]]){
      if(points.length)overlay.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({color,depthTest:false,transparent:true})));
    }
    if(spheres.length){
      const mesh=new T.InstancedMesh(new T.SphereGeometry(project.rules.radius,10,6),
        new T.MeshBasicMaterial({color:0xff9b53,transparent:true,opacity:.7,depthTest:false}),spheres.length);
      spheres.forEach((p,i)=>mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(p)));
      overlay.add(mesh);
    }
    lastOverlay=false;
  }
  let accumulated=0;
  function recordTravel(dt){
    const a=project.atlas;
    const x=coord(camera.position.x),z=coord(camera.position.z);
    accumulated+=dt*120;
    const visit=a.visits[0]?.x!==x||a.visits[0]?.z!==z;
    if(!visit&&accumulated<120)return;
    const tick=Math.min(Number.MAX_SAFE_INTEGER,a.tick+Math.floor(accumulated));
    const updated=reviseAtlas(a,{kind:'clock',tick,traffic:a.traffic});
    accumulated%=1;
    project={...project,atlas:visit?reviseAtlas(updated,{kind:'visit',x,z,tick}):updated};
    events.observe?.(project);
  }
  function animate(now){
    frame=undefined;
    if(lost||disposed)return;
    const ms=lastTime?now-lastTime:0,dt=Math.min(.075,ms/1000);lastTime=now;
    if(quality==='auto'&&keys.size&&!software&&ms>0){
      slow=ms>32?slow+1:Math.max(0,slow-1);
      stable=ms<19?stable+1:0;
      if(slow>=24&&scale>.7){scale=Math.max(.7,scale-.15);slow=0;resolution()}
      if(stable>=180&&scale<1){scale=Math.min(1,scale+.15);stable=0;resolution()}
    }
    if(keys.size){
      if(!flight())pose('flight');
      const d=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
      steer(camera,d('ArrowLeft','ArrowRight')*dt*1.4,d('KeyR','KeyF')*dt);
      const offset=direction(camera,d('KeyW','KeyS'),d('KeyD','KeyA'),d('ArrowUp','ArrowDown'));
      if(offset.lengthSq()){
        travel(offset.multiplyScalar(dt*project.rules.speed*(keys.has('Space')?2:1)));
        if(project.atlas)recordTravel(dt);
      }
      stream();redraw();
    }
    // A stationary camera consumes no GPU frames. Coalesce arriving worker
    // packets while keeping input responsive and final coverage observable.
    if(!keys.size&&stats.pending&&stats.loaded>9&&stats.loaded%6>=2&&lastOverlay){
      // Worker messages schedule the next paint.
      return;
    }
    if(dirty||lastOverlay){
      if(lastOverlay)overlayLines();
      if(dirty>0)dirty--;
      light(project,camera,mode,flight()?camera.position:orbit.target,!stats.pending&&shadowDirty);
      if(!stats.pending)shadowDirty=false;
      renderer.render(scene,camera);
      const {memory,render}=renderer.info;
      Object.assign(stats,{frames:stats.frames+1,position:camera.position.toArray(),mode,
        triangles:render.triangles,drawCalls:render.calls,geometries:memory.geometries,tiles:tiles.size,
        near:[...tiles.values()].filter(t=>!t.tile.far).length,water:water.position.y});
      if(ms){stats.dt.push(ms);if(stats.dt.length>180)stats.dt.shift()}
    }
    if(keys.size||dirty)wake();
    else lastTime=0;
  }
  function resize(){
    resolution();
    const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();redraw();
  }
  const observer=new ResizeObserver(resize),input=new AbortController();
  observer.observe(canvas);resize();
  canvas.addEventListener('pointerdown',e=>{
    if(flight()&&!drag&&e.button===0){drag={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId)}
  },{signal:input.signal});
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id===e.pointerId){
      steer(camera,(drag.x-e.clientX)*.004,(drag.y-e.clientY)*.004);
      drag.x=e.clientX;drag.y=e.clientY;redraw();
    }
  },{signal:input.signal});
  canvas.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null},{signal:input.signal});
  canvas.addEventListener('wheel',e=>{
    if(flight()){e.preventDefault();travel(camera.getWorldDirection(v()).multiplyScalar(Math.sign(-e.deltaY)*6));stream();redraw()}
  },{passive:false,signal:input.signal});
  function snapshot(width=0){
    if(lost)throw Error('WebGL context lost');
    renderer.render(scene,camera);
    if(!width)return canvas.toDataURL();
    const image=document.createElement('canvas');image.width=width;image.height=Math.round(width*.6);
    const scale=Math.max(width/canvas.width,image.height/canvas.height);
    image.getContext('2d').drawImage(canvas,(width-scale*canvas.width)/2,(image.height-scale*canvas.height)/2,scale*canvas.width,scale*canvas.height);
    return image.toDataURL('image/jpeg',.85);
  }
  return {
    fingerprints(){return Object.fromEntries([...tiles].map(([k,t])=>[k,tileDigest(t.tile)]))},
    start(p){change(p,true);redraw()},
    changeQuality,
    change,pose,view,pick,stats,layers,keys,clearKeys,snapshot,redraw,
    refresh(){lastOverlay=true;shadowDirty=true;redraw()},
    get ecosystem(){
      const values=[0,0,0];
      for(const {tile} of tiles.values())if(tile.details){
        values[0]+=tile.details.trees;values[1]+=tile.buildings;values[2]+=tile.details.waterCells;
      }
      return values;
    },
    get selected(){return selected},get project(){return project},
    get clearance(){return nearest(camera.position,100)-project.rules.radius},
    set cut(value){clip.constant=value;redraw()},
    press(key){
      if(!flight()){
        const saved=view();saved.mode='flight';pose('flight',saved);
      }
      keys.add(key);wake();
    },
    retry(){
      if(disposed)return;
      stats.workerRestarts=0;
      while(workers.length<2)launchWorker();
      stats.lastFailure=null;center='';stream();redraw();
    },
    glb(){
      const ready=[...tiles.values()].filter(t=>!t.tile.far);
      if(lost||stats.pending||stats.lastFailure||ready.some(t=>wanted.get(key(t.tile.x,t.tile.z))!==false)||ready.length!==(nearRadius*2+1)**2)throw Error('Incomplete physical coverage');
      return exportTiles(ready.map(t=>t.tile),project);
    },
    dispose(){
      if(disposed)return;
      disposed=true;cancelAnimationFrame(frame);orbit.dispose();
      for(const g of pool)g.dispose();pool.length=0;
      canvas.removeEventListener('webglcontextlost',contextLost);
      canvas.removeEventListener('webglcontextrestored',restored);observer.disconnect();input.abort();
      for(const s of workers){clearTimeout(s.deadline);s.worker.terminate()}
      workers.length=queue.length=0;
      scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()});
      scene.traverse(o=>o.shadow?.dispose());
      tiles.clear();wanted.clear();refreshIds.clear();staged.clear();keys.clear();scene.clear();
      stats.bytes=stats.groupBytes=stats.pooledBytes=stats.pending=stats.tiles=stats.near=0;
      river.dispose();material.dispose();wire.dispose();renderer.dispose();
    }
  };
}
