import { Vector3 } from "three";
import { designSweep, sweepMesh } from "./parametric.js";
import { validateContinuumRecipe } from "./continuum-contract.js";

const vector = point=>new Vector3(...point);
const smooth = fraction=>fraction**3*(10-15*fraction+6*fraction*fraction);
const section = width=>[[-width/2,0],[width/2,0],[width/2,-1.6],[-width/2,-1.6]];
const elevation = 44;
const evidence = "continuum";

export function continuumProfile(capabilities) {
  const flow=capabilities.surfaceFlow;
  return {version:2,id:"jielliuq-surface-flow",engineVersion:capabilities.version,engineSource:capabilities.source,
    hullRadius:capabilities.bodyRadius,clearance:flow.clearanceM,
    speed:56,minimumSpeed:flow.minimumSpeedMps,lateralAcceleration:flow.designNormalAccelerationMps2,
    brakingDeceleration:flow.brakingDecelerationMps2,forwardAcceleration:flow.forwardAccelerationMps2,
    contactSeconds:1.5,departureSeconds:1,departurePitchRadians:0.065,
    followingJerkTarget:flow.followingJerkTargetMps3};
}

export function makeContinuumWorld(seed, capabilities, overrides={}) {
  if (!Number.isInteger(seed) || seed<0 || seed>0xffffffff) throw Error("Invalid Continuum seed");
  const recipe=validateContinuumRecipe({version:1,ruleRevision:7,ribbonRadius:96,helixRadius:86,
    bowlDepth:20,branchSpread:126,capabilities:structuredClone(capabilities),...overrides});
  const origin=[0,elevation+10,-400], survey=[0,elevation+90,220];
  return {version:"2.0",name:"Continuum District · 连续体城区",seed,
    style:{sky:"#e7b7b0",stone:"#6d9994",accent:"#c87186",light:1.65},
    motion:{action:"flight",speed:56},physics:{radius:capabilities.bodyRadius},
    streaming:{cellSize:256,radius:3},budget:{instances:512,operations:4096},assets:[],
    unknowns:["Architectural predictions are not flight qualification.",
      "Surface Flow is restricted to digest-bound, independently replayed static assets.",
      "Issue #96 remains outside the supported asset set."],
    topology:{spawn:"arrival",nodes:[{id:"arrival",position:origin,rule:"beacon"},
      {id:"courtyard",position:survey,rule:"beacon"}],edges:[["arrival","courtyard"]]},
    prototypes:{beacon:{op:"transform",evidence,offset:[-110,-32,0],
      child:{op:"emit",evidence,shape:"ring",size:[15,15,2],material:"accent",solid:false}}},
    evidence:[{id:evidence,kind:"decision",source:"docs/continuum.md",confidence:1,
      claim:"Original finite district: rising ribbons frame an open courtyard; a helical belvedere, sunken sky bowl, branching promenade and rhythmic arcade guide free exploration."}],
    extensions:{continuumRecipe:recipe,movementProfile:continuumProfile(capabilities),
      flightEntry:{version:1,position:origin,toward:[0,origin[1],origin[2]+30]},
      catalog:{id:"continuum",version:"1.0.0",author:"V2Wpro contributors",license:"MIT",
        source:"https://github.com/styayur/V2Wpro"}}};
}

export function compileContinuumWorld(world) {
  const recipe=validateContinuumRecipe(world.extensions.continuumRecipe);
  const profile=continuumProfile(recipe.capabilities);
  const surfaces=[], edges=[], sockets=new Map(), landmarks=[];
  const modulation=1+((world.seed%997)/996-0.5)*0.08;
  function framed(center, tangent, right=[1,0,0]) {
    const forward=vector(tangent).normalize(), lateral=vector(right).projectOnPlane(forward).normalize();
    return {center,right:lateral.toArray(),up:forward.cross(lateral).normalize().toArray()};
  }
  function pathFrame(path,fraction) {
    const delta=0.00001;
    const forward=vector(path(Math.min(1,fraction+delta))).sub(vector(path(Math.max(0,fraction-delta)))).normalize();
    return framed(path(fraction),forward.toArray(),[forward.z,0,-forward.x]);
  }
  function addSurface(id,module,evaluate,width,material="stone",navigable=true,knots) {
    const sample=fraction=>({t:fraction,...evaluate(fraction)});
    const design=designSweep(id,sample,typeof width==="number" ? section(width):width,knots);
    surfaces.push({id,module,material,render:sweepMesh(design),collision:sweepMesh(design,true)});
    if (navigable) {
      const points=design.collisionStations.map(row=>row.center.map((coordinate,axis)=>
        coordinate+profile.clearance*row.up[axis]));
      const from=id+"-entry",to=id+"-exit";
      const first=design.collisionStations[0],last=design.collisionStations.at(-1);
      for (const [key,row] of [[from,first],[to,last]]) {
        const forward=vector(row.right).cross(vector(row.up));
        sockets.set(key,{id:key,center:row.center,forward:forward.toArray(),up:row.up,
          width:typeof width==="number" ? width:32});
      }
      edges.push({id,from,to,module,points,zones:[{kind:"capture",from:0,to:0.12},
        {kind:"glide",from:0.12,to:0.85},{kind:"release",from:0.35,to:0.9},{kind:"escape",from:0.9,to:1}]});
    }
    return design;
  }
  function path(id,module,curve,width,material="stone",navigable=true) {
    return addSurface(id,module,fraction=>pathFrame(curve,fraction),width,material,navigable);
  }
  function channel(id,module,curve,width,length,knots,opening=()=>1) {
    const cross=Array.from({length:17},(_,index)=>[width*(index-8)/16,6*((index-8)/8)**2]);
    const profile=[...cross,...cross.toReversed().map(([across,height])=>[across,height-1.6])];
    return addSurface(id,module,fraction=>{
      const frame=pathFrame(curve,fraction);
      const depth=smooth(Math.min(1,fraction*length/40))*smooth(Math.min(1,(1-fraction)*length/60))*opening(fraction);
      const top=cross.map(([across,height])=>[across,height*depth]);
      frame.section=[...top,...top.toReversed().map(([across,height])=>[across,height-1.6])];
      return frame;
    },profile,"stone",true,knots);
  }
  const arcadeLength=260;
  path("arcade-deck","Flight Arcade",fraction=>[0,elevation,-440+arcadeLength*fraction],42);
  for (let index=0;index<9;index++) {
    const depth=-400+index*27;
    const height=30+3*Math.sin(index*Math.PI/8);
    const arch=fraction=>{
      const angle=Math.PI*fraction;
      return framed([-34*Math.cos(angle),elevation+height*Math.sin(angle),depth],
        [34*Math.sin(angle),height*Math.cos(angle),0],[0,0,1]);
    };
    addSurface("arcade-vault-"+index,"Flight Arcade",arch,3,"accent",false);
  }
  landmarks.push({id:"arcade",name:"Flight Arcade",position:[0,elevation,-300],role:"compression"});
  path("courtyard-deck","Aerial Courtyard",fraction=>[0,elevation,-180+200*fraction],112);
  landmarks.push({id:"courtyard",name:"Aerial Courtyard",position:[0,elevation,-80],role:"recovery"});
  const spread=recipe.branchSpread*modulation;
  const junctionLength=recipe.ruleRevision>=3 ? 360:240;
  const junctionEnd=20+junctionLength;
  for (const side of [-1,1]) {
    const curve=fraction=>[side*spread*smooth(recipe.ruleRevision>=3
        ? Math.max(0,Math.min(1,(fraction*junctionLength-40)/240)):fraction),
      elevation,20+junctionLength*fraction];
    const id="junction-"+(side<0 ? "west":"east");
    if (recipe.ruleRevision===4) channel(id,"Flow Junction",curve,36,junctionLength,undefined,
      fraction=>smooth(Math.max(0,Math.min(1,(Math.abs(curve(fraction)[0])-22)/20))));
    else path(id,"Flow Junction",curve,36);
  }
  landmarks.push({id:"junction",name:"Flow Junction",position:[0,elevation,20],role:"choice"});
  const ribbonRadius=recipe.ribbonRadius*modulation, lead=80, tail=100;
  const ribbonLength=lead+Math.PI*ribbonRadius+tail;
  const ribbonFrame=fraction=>{
    const distance=fraction*ribbonLength;
    if (distance<=lead) return framed([-spread,elevation,junctionEnd+distance],[0,0,1]);
    if (distance>=lead+Math.PI*ribbonRadius)
      return framed([-spread,elevation+2*ribbonRadius,junctionEnd+lead-(distance-lead-Math.PI*ribbonRadius)],[0,0,-1]);
    const angle=(distance-lead)/ribbonRadius;
    return framed([-spread,elevation+ribbonRadius*(1-Math.cos(angle)),junctionEnd+lead+ribbonRadius*Math.sin(angle)],
      [0,Math.sin(angle),Math.cos(angle)]);
  };
  addSurface("ribbon-wall","Ribbon Wall",ribbonFrame,38,"stone",true,
    [0,lead/ribbonLength,(lead+Math.PI*ribbonRadius/2)/ribbonLength,(lead+Math.PI*ribbonRadius)/ribbonLength,1]);
  landmarks.push({id:"ribbon",name:"Ribbon Wall",position:[-spread,elevation+ribbonRadius,junctionEnd+lead],role:"inversion"});
  const bowlLength=280, bowlDepth=recipe.bowlDepth*modulation;
  const bowlCurve=fraction=>[spread,elevation-bowlDepth*Math.sin(Math.PI*fraction)**2,junctionEnd+bowlLength*fraction];
  const bowlHalfWidth=recipe.ruleRevision>=2 ? 64:48;
  const bowlSection=Array.from({length:17},(_,index)=>[bowlHalfWidth*(index-8)/8,14*((index-8)/8)**2]);
  addSurface("sky-bowl","Sky Bowl",fraction=>{
    const frame=pathFrame(bowlCurve,fraction);
    if (recipe.ruleRevision>=3) {
      const rim=smooth(Math.min(1,fraction*4))*smooth(Math.min(1,(1-fraction)*4));
      const top=bowlSection.map(([across,height])=>[across,height*rim]);
      frame.section=[...top,...top.toReversed().map(([across,height])=>[across,height-1.6])];
    }
    return frame;
  },
    [...bowlSection,...bowlSection.toReversed().map(([across,height])=>[across,height-1.6])]);
  landmarks.push({id:"bowl",name:"Sky Bowl",position:[spread,elevation-bowlDepth,junctionEnd+bowlLength/2],role:"release"});
  const towerX=310,towerZ=-120,radius=recipe.helixRadius*modulation,lift=170;
  const helixRunout=recipe.ruleRevision>=3 ? 100:0;
  const helixFraction=2*Math.PI*radius/(2*Math.PI*radius+helixRunout);
  const helixCurve=fraction=>{
    if (fraction>helixFraction)
      return [towerX,elevation+lift,towerZ+helixRunout*(fraction-helixFraction)/(1-helixFraction)];
    const progress=fraction/helixFraction,angle=2*Math.PI*progress;
    return [towerX+radius*(1-Math.cos(angle)),elevation+lift*smooth(progress),towerZ+radius*Math.sin(angle)];
  };
  const helixKnots=recipe.ruleRevision>=3 ? [0,helixFraction/4,helixFraction/2,3*helixFraction/4,helixFraction,1]:undefined;
  if (recipe.ruleRevision===4 || recipe.ruleRevision===5)
    channel("helix-tower","Helix Tower",helixCurve,34,2*Math.PI*radius+helixRunout,helixKnots);
  else addSurface("helix-tower","Helix Tower",fraction=>pathFrame(helixCurve,fraction),34,"stone",true,helixKnots);
  path("helix-approach","Helix Tower",fraction=>[towerX,elevation,towerZ-130+130*fraction],34);
  const returnDisplacement=recipe.ruleRevision ? 2*(profile.clearance+profile.hullRadius+17):0;
  path("helix-release","Helix Tower",fraction=>[towerX+returnDisplacement*smooth(fraction),
    elevation+lift,towerZ+helixRunout+180*fraction],recipe.ruleRevision>=2 ? 64:34);
  landmarks.push({id:"helix",name:"Helix Tower",position:[towerX+radius,elevation+lift/2,towerZ],role:"landmark"});
  for (const side of [-1,1]) {
    if (recipe.ruleRevision>=7) {
      const balconyCurve=fraction=>{
        const progress=Math.max(0,Math.min(1,(400*fraction-60)/280));
        const rise=Math.sin(Math.PI*progress)**2;
        return [side*(140+35*rise),elevation+24*rise,-200+400*fraction];
      };
      addSurface("courtyard-balcony-"+side,"Aerial Courtyard",
        fraction=>pathFrame(balconyCurve,fraction),30,"accent",true,[0,0.15,0.5,0.85,1]);
    } else path("courtyard-balcony-"+side,"Aerial Courtyard",fraction=>[
        side*(140+35*Math.sin(Math.PI*fraction)),elevation+24*Math.sin(Math.PI*fraction)**2,-170+220*fraction],
        recipe.ruleRevision>=2 ? 30:20,"accent");
    for (let petal=0;petal<3;petal++) {
      const centerX=side*(250+petal*65),centerZ=-330+petal*65,height=95+petal*34;
      addSurface("city-petal-"+side+"-"+petal,"Belvedere",fraction=>{
        const angle=Math.PI*fraction;
        return framed([centerX+18*Math.cos(angle),elevation-36+height*Math.sin(angle),centerZ],
          [-18*Math.sin(angle),height*Math.cos(angle),0],[0,0,-1]);
      },10+petal*3,petal%2 ? "accent":"stone",false);
    }
  }
  const sharedConnections=[
    ["arcade-deck-exit","courtyard-deck-entry"],["courtyard-deck-exit","junction-west-entry"],
    ["courtyard-deck-exit","junction-east-entry"],["junction-west-exit","ribbon-wall-entry"],
    ["junction-east-exit","sky-bowl-entry"],["helix-approach-exit","helix-tower-entry"],
    ["helix-tower-exit","helix-release-entry"],
  ];
  return {format:"motion-topology-1",seed:world.seed,profile,surfaces,edges,sockets:[...sockets.values()],
    legacyColliders:[],source:"V2Wpro Curvogenesis",landmarks,connections:sharedConnections,
    ruleRevision:recipe.ruleRevision,capabilities:recipe.capabilities};
}
