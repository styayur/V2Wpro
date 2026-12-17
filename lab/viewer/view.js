import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { curvature } from "../core/curve.js";
import { turnEnvelope, STOCK_LIMITS } from "../core/envelope.js";

const $=id=>document.getElementById(id);
const vec=p=>new T.Vector3(...p);
const fixed=n=>Number(n.toFixed(2));
const defaults={"silk-expanse":"grammar","luminous-subterra":"lsystem","celestial-archipelago":"ridge"};
const loader=new GLTFLoader();
let cameras="orbit", views=[], busy=false, displayed=null;

function release(group) {
  const materials=new Set();
  group.traverse(n=>{n.geometry?.dispose();if(n.material) materials.add(n.material);});
  materials.forEach(m=>m.dispose());
  group.clear();
}

async function preview(world,card) {
  const {id,row,routes,nodes}=world,d=row.descriptor;
  const el=s=>card.querySelector(s);
  el("h2").textContent=world.name;
  el(".caption small").textContent=world.method.toUpperCase()+"  /  SEED "+world.seed;
  const measures=[["航线总长",fixed(d.totalLengthM/1000)+" km"],["分支点",d.branchNodes],["环路",d.cycles],
    ["垂直落差",Math.round(d.heightRangeM)+" m"],["最小净空",fixed(row.measured.minClearanceM)+" m"]];
  for(const [name,value] of measures) {
    const item=document.createElement("div");
    item.innerHTML="<small>"+name+"</small><b>"+value+"</b>";
    el(".metrics").append(item);
  }
  el("footer span").textContent=(row.generatorOk?"生成通过":"生成异常")+" · "+
    (row.measured.ok?"几何通过":"几何异常")+" · Legacy";
  if (!row.eligible) {
    el("footer span").className="bad";
    el("footer span").textContent+=" · 未通过筛查";
  }
  const motion=row.motion;
  el(".findings").textContent=motion ?
    "运动探针 · 脱离 "+motion.released+"/"+motion.attempts+" · 转接 "+motion.reached+"/"+motion.transfers+
    " · 受阻 "+motion.blocked.length+" · 净空待查 "+motion.uncertain.length+
    (row.game ?  "  |  Chromium 玩家机检查 "+row.game.filter(f=>f.player).length+"/"+row.game.length+
      " · 僚机碰撞 "+row.game.reduce((sum,f)=>sum+f.wingImpacts,0) : "  |  无浏览器记录") :
    "此包无收录的运动记录";
  if (motion?.blocked.length || row.game?.some(f=>!f.player || f.wingImpacts)) el(".findings").classList.add("bad");
  for(const [cls,path,ext] of [[".glb","mesh","glb"],[".zip","hybrid","zip"]]) {
    el(cls).href="/"+id+"/"+path;
    el(cls).download=world.theme+"-"+world.method+"-"+world.seed+"."+ext;
  }
  const canvas=el("canvas"),scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1,.5,16000);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  const controls=new OrbitControls(camera,canvas);
  controls.maxDistance=8500;
  controls.minDistance=3;
  const sun=new T.DirectionalLight(0xffe2c1,2.1);
  sun.position.set(200,480,-240);
  scene.add(sun,new T.HemisphereLight(0xe6f4ff,0x939ac6,1.65));
  const topology=new T.Group(),risks=new T.Group();
  scene.add(topology,risks);
  const draw=()=>renderer.render(scene,camera);
  const observer=new ResizeObserver(resize);
  function resize() {
    const {clientWidth:w,clientHeight:h}=el(".stage");
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    const previous=camera.aspect;
    camera.aspect=w/h;
    if ((cameras==="orbit" || cameras==="plan") && previous!==camera.aspect) {
      const ratio=Math.min(1.25,previous)/Math.min(1.25,camera.aspect);
      camera.position.sub(controls.target).multiplyScalar(ratio).add(controls.target);
    }
    camera.updateProjectionMatrix();
    draw();
  }
  function destroy() {
    observer.disconnect();
    controls.dispose();
    release(scene);
    renderer.dispose();
    renderer.forceContextLoss();
  }
  try {
    const visual=(await loader.loadAsync("/"+id+"/mesh")).scene;
    scene.add(visual);
    const solid=(await loader.loadAsync("/"+id+"/collision")).scene;
    scene.add(solid);
    const support=new T.MeshBasicMaterial({color:0x65cecf,wireframe:true});
    const barrier=new T.MeshBasicMaterial({color:0xf4926e,wireframe:true});
    solid.traverse(mesh=>{
      if (!mesh.isMesh) return;
      mesh.material.dispose();
      mesh.material=mesh.userData.skimmerRole==="SURFACE"?support:barrier;
    });
    const box=new T.Box3().setFromObject(visual),center=box.getCenter(new T.Vector3());
    const extent=box.getSize(new T.Vector3());
    function line(points,color,group) {
      const mesh=new T.Line(new T.BufferGeometry().setFromPoints(points.map(vec)),
        new T.LineBasicMaterial({color,depthTest:false,transparent:true}));
      mesh.renderOrder=3;
      group.add(mesh);
    }
    function mark(p,r,color,group) {
      const spot=new T.Mesh(new T.SphereGeometry(r,12,8),new T.MeshBasicMaterial({color,depthTest:false,transparent:true}));
      spot.position.copy(vec(p));
      spot.renderOrder=4;
      group.add(spot);
    }
    for (const route of routes) line(route.points,0x86fff2,topology);
    nodes.forEach(({p,degree},i)=>mark(p,!i?18:degree>=3?14:8,!i?0xffffff:degree>=3?0xffbb6c:0x69ead3,topology));
    function update() {
      visual.visible=!$("collision").checked;
      solid.visible=!visual.visible;
      topology.visible=$("routes").checked;
      risks.visible=$("hazards").checked;
      release(risks);
      let count=0;
      const limit=1/turnEnvelope(Number($("speed").value)).radiusM;
      if (risks.visible) for (const route of routes) {
        const k=curvature(route.points,2);
        k.forEach((v,i)=>{
          if(v>limit) { count++;line(route.points.slice(Math.max(0,i-1),i+2),0xffc043,risks); }
        });
        const m=row.measured.routes.find(e=>e.id===route.id);
        if (m && m.minimumClearanceM<STOCK_LIMITS.obstacleClearanceM) mark(route.points[m.worstChord],15,0xff4a60,risks);
      }
      const stops=row.motion?.stops??[];
      if (risks.visible) for (const stop of stops) mark(stop.point,9,stop.blocked?0xff52c4:0xe698ff,risks);
      el(".legend").textContent=risks.visible ? "弯道 "+count+" · 净空 "+row.measured.warnings.length+" · 运动复查 "+(row.motion?stops.length:"未收录") :
        "拖动旋转  /  滚轮缩放  /  右键平移";
      draw();
    }
    function cameraAt(mode) {
      const span=Math.max(extent.x,extent.z);
      camera.up.set(0,1,0);
      if (mode==="entry") {
        camera.position.copy(vec(world.spawn.position)).add(new T.Vector3(0,5,-8));
        controls.target.copy(vec(world.spawn.toward));
      } else if (mode==="fork") {
        const fork=nodes.find(n=>n.degree>=3)??nodes[1];
        controls.target.copy(vec(fork.p));
        camera.position.copy(controls.target).add(new T.Vector3(78,140,122));
      } else {
        controls.target.copy(center);
        if(mode==="plan") {
          camera.up.set(0,0,-1);
          camera.position.copy(center).add(new T.Vector3(0,Math.max(extent.x/camera.aspect,extent.z)*1.22+extent.y/2,0));
        } else {
          camera.position.copy(center).add(new T.Vector3(.67,.67,.77).multiplyScalar(
            span*Math.max(.86,1.09/camera.aspect)));
        }
      }
      controls.update();
      draw();
    }
    controls.addEventListener("change",draw);
    observer.observe(el(".stage"));
    resize();
    cameraAt(cameras);
    update();
    return {destroy,update,cameraAt};
  } catch(e) {destroy();throw e;}
}

async function generate() {
  if (busy || !$("form").reportValidity()) return;
  busy=true;
  $("generate").disabled=true;
  $("status").className="";
  $("status").textContent="生成并测量碰撞几何…";
  const seeds=[$("seed").value,$("compare").value].filter(Boolean);
  try {
    const query=new URLSearchParams({theme:$("theme").value,method:$("method").value,edges:$("edges").value});
    const worlds=await Promise.all(seeds.map(async seed=>{
      const response=await fetch("/world?"+query+"&seed="+encodeURIComponent(seed));
      if(!response.ok) throw Error(await response.text());
      return response.json();
    }));
    views.forEach(v=>v.destroy());
    views=[];
    const cards=worlds.map(()=>$("card").content.firstElementChild.cloneNode(true));
    $("views").replaceChildren(...cards);
    for(const [i,w] of worlds.entries()) views.push(await preview(w,cards[i]));
    const {theme,method,seed}=worlds[0];
    displayed={theme,method,seed,custom:!!query.get("edges")};
    $("data").textContent=JSON.stringify(worlds.map(w=>({name:w.name,buildMs:w.buildMs,...w.row})),null,2);
    $("status").textContent="已测量 "+worlds.length+" 个世界 · "+worlds.map(w=>Math.round(w.buildMs)+" ms").join(" / ");
    renderArchive();
    history.replaceState(null,"","?"+query+"&seed="+seeds[0]+(seeds[1]?"&compare="+seeds[1]:""));
  } catch(e) {
    $("status").textContent="无法生成 · "+e.message;
    $("status").className="bad";
  } finally { busy=false; $("generate").disabled=false; }
}
$("form").onsubmit=e=>{e.preventDefault(); generate();};
$("theme").onchange=()=>{$("method").value=defaults[$("theme").value];};
for (const button of document.querySelectorAll("[data-camera]")) button.onclick=()=>{
  document.querySelector(".active").classList.remove("active");
  button.classList.add("active");
  cameras=button.dataset.camera;
  views.forEach(v=>v.cameraAt(cameras));
};
for(const key of ["routes","collision","hazards","speed"]) $(key).onchange=()=>views.forEach(v=>v.update());
const query=new URLSearchParams(location.search);
for(const key of ["theme","method","seed","edges","compare"]) if(query.has(key)) $(key).value=query.get(key);
if (!query.has("method")) $("theme").onchange();
let directory;
function renderArchive() {
  if (!directory) return;
  const entries=$("filter").value==="references" ? directory.references :
    directory.screened.filter(e=>e.theme===$("theme").value && e.method===$("method").value);
  $("atlas").replaceChildren();
  if (!entries.length) $("atlas").textContent="该组合没有通过全部探针的入档样本。";

  for(const e of entries) {
    const button=document.createElement("button"), small=document.createElement("small");
    button.dataset.theme=e.theme;
    button.textContent=e.name+"  /  "+e.seed;
    small.textContent=(e.cell==null?"对照 · ":"入档 · ")+e.method+" · "+e.cycles+" 环 · "+e.branchNodes+" 岔口 · "+Math.round(e.heightRangeM)+" m";
    button.append(small);
    button.onclick=()=>{
      if (busy) return;
      const compatible=displayed?.theme===e.theme && displayed.method===e.method && !displayed.custom;
      $("compare").value=compatible && displayed.seed!==e.seed ? String(displayed.seed) : "";
      $("theme").value=e.theme;
      $("method").value=e.method;
      $("seed").value=e.seed;
      $("edges").value="";
      generate();
    };
    $("atlas").append(button);
  }
}
$("filter").onchange=renderArchive;
for (const id of ["theme","method"]) $(id).addEventListener("change",renderArchive);
fetch("/atlas").then(r=>r.json()).then(data=>{directory=data;renderArchive();});
generate();
