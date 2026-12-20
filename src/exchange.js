import { createGlbWriter } from "./glb-writer.js";
import { BoxGeometry, Color, IcosahedronGeometry, TorusGeometry } from "three";
import { contactDeck, deckCycles } from "./contact-deck.js";
import { inspectRoutes, realize, segmentClear } from "./morph.js";
import { compileKineticWorld } from "./kinetic-world.js";

// The original district approach points into a facade. Reuse the surveyed
// crest-to-exit line in source coordinates. The host applies its own offset.
// Preserve raw exportExchange bytes for archival consumers and old reports.
export function flightStudy(world) {
  const nodes=world.topology.nodes;
  if(!nodes?.some(n=>n.rule==='district'&&n.id==='approach'))return world;
  const position=nodes.find(n=>n.id==='crest')?.position;
  const toward=nodes.find(n=>n.id==='exit')?.position;
  if(!position||!toward||Math.abs(position[1]-toward[1])>.001||
    Math.hypot(...position.map((n,i)=>n-toward[i]))<60||
    !segmentClear(position,toward,7,realize(world,{includeSolidity:true}).solids))
    throw Error('Blocked district takeoff corridor');
  return {...world,extensions:{...world.extensions,flightEntry:{version:1,position,toward}}};
}

// Bake an independently readable, static local-world GLB. Collision meshes use
// the WorldIR solid extents because the recipient collides with triangles.
export function exportExchange(world) {
  const scene = realize(world,{includeSolidity:true});
  const kinetic = compileKineticWorld(world,scene);
  if (scene.items.length >= 2500) throw Error("Exchange exceeds 2499 mesh nodes");
  const routes = inspectRoutes(world, scene);
  if (!routes.connected || routes.blockedEdges.length) throw Error("Exchange requires clear physical routes");
  if (!scene.solids.length && !kinetic?.surfaces.length) throw Error("Recipient requires collision geometry");
  const materials = ["stone", "accent"].map(slot => ({
    name: slot, pbrMetallicRoughness: {
      baseColorFactor: [...new Color(world.style[slot]).toArray(), 1], metallicFactor: 0, roughnessFactor: 1
    }
  }));
  const gltf = { asset: { version: "2.0", generator: "V2Wpro exchange" }, scene: 0,
    scenes: [{ name: world.name, nodes: [], extras: { seed: world.seed, topology: world.topology,
      ...(world.extensions.flightEntry ? {flightEntry:world.extensions.flightEntry} : {}),
      assets: world.assets.map(({ uri, source, license }) => ({ assetPath: uri, source, license })),
      evidence: world.evidence, unknowns: world.unknowns } }],
    nodes: [], meshes: [], materials, buffers: [], bufferViews: [], accessors: [] };
  if (world.extensions.catalog) gltf.scenes[0].extras.worldCatalog = {
    ...world.extensions.catalog, seed: world.seed, geometry: "static",
    coordinates: "RH-Y-up-meters", environment: { ...world.style },
  };
  const { accessor, finish } = createGlbWriter(gltf);
  let triangleCount = 0;
  const shapes = new Map(), meshes = new Map();
  function geometry(shape, cycles = 0) {
    if (shapes.has(shape)) return shapes.get(shape);
    const g = cycles ? contactDeck((shape === "deck-proxy" ? 24 : 64) * cycles, cycles)
      : shape === "rock" || shape === "mound" ? new IcosahedronGeometry(0.5, shape === "mound" ? 1 : 0)
      : shape === "arch" || shape === "ring" ? new TorusGeometry(0.5, 0.045, 8, 40, shape === "arch" ? Math.PI : 2 * Math.PI)
      : new BoxGeometry();
    g.computeBoundingBox();
    const bounds = { min: g.boundingBox.min.toArray(), max: g.boundingBox.max.toArray() };
    const attributes = { POSITION: accessor(g.attributes.position.array, "VEC3", bounds),
      NORMAL: accessor(g.attributes.normal.array, "VEC3") };
    const primitive = { attributes };
    if (g.index) primitive.indices = accessor(g.index.array, "SCALAR");
    const result = { primitive, triangles: (g.index?.count ?? g.attributes.position.count) / 3 };
    shapes.set(shape, result);
    return result;
  }
  const solidLow = [Infinity, Infinity, Infinity], solidHigh = [-Infinity, -Infinity, -Infinity];
  const low = [Infinity,Infinity,Infinity], high = [-Infinity,-Infinity,-Infinity];
  for (const item of scene.items) {
    const solid = item.solid;
    const cycles = solid && deckCycles(world, item);
    const shape = cycles ? "deck-skin" : solid || item.shape === "asset" ? "box" : item.shape;
    const { primitive, triangles } = geometry(shape, cycles);
    triangleCount += triangles;
    const key = shape + "/" + item.material;
    if (!meshes.has(key)) meshes.set(key, gltf.meshes.push({ primitives: [
      { ...primitive, material: item.material === "accent" ? 1 : 0 }
    ] }) - 1);
    const bounds = gltf.accessors[primitive.attributes.POSITION];
    item.position.forEach((p,i) => {
      if (solid) {
        solidLow[i] = Math.min(solidLow[i], p - item.size[i] / 2);
        solidHigh[i] = Math.max(solidHigh[i], p + item.size[i] / 2);
      }
      low[i] = Math.min(low[i], p + item.size[i] * bounds.min[i]);
      high[i] = Math.max(high[i], p + item.size[i] * bounds.max[i]);
    });
    gltf.scenes[0].nodes.push(gltf.nodes.length);
    gltf.nodes.push({ mesh: meshes.get(key), name: item.shape + "-" + gltf.nodes.length,
      translation: item.position, scale: item.size, extras: { skimmerRole: solid && !cycles ? "SURFACE" : "DECORATION",
        shape: item.shape, evidence: item.evidence, asset: item.asset } });
    if (cycles) {
      const proxy = geometry("deck-proxy", cycles);
      triangleCount += proxy.triangles;
      const name = "contact-proxy";
      if (!meshes.has(name)) {
        const material = materials.push({ name, alphaMode:"MASK", alphaCutoff:0.5,
          pbrMetallicRoughness:{baseColorFactor:[0,0,0,0]} }) - 1;
        meshes.set(name,gltf.meshes.push({primitives:[{...proxy.primitive,material}]}) - 1);
      }
      gltf.scenes[0].nodes.push(gltf.nodes.length);
      gltf.nodes.push({mesh:meshes.get(name),name,translation:item.position,scale:item.size,
        extras:{skimmerRole:"SURFACE",collisionOnly:true,evidence:item.evidence}});
    }
  }
  if (kinetic) {
    const proxyMaterial=materials.push({name:"kinetic collision",alphaMode:"MASK",alphaCutoff:0.5,
      pbrMetallicRoughness:{baseColorFactor:[0,0,0,0]}})-1;
    gltf.scenes[0].extras.motionTopology={format:kinetic.format,level:"authored",
      profile:kinetic.profile,edges:kinetic.edges,sockets:kinetic.sockets,
      ...(kinetic.connections ? {connections:kinetic.connections,landmarks:kinetic.landmarks,
        capabilities:kinetic.capabilities,ruleRevision:kinetic.ruleRevision} : {})};
    for (const surface of kinetic.surfaces) {
      for (const role of ["render","collision"]) {
        const g=surface[role], proxy=role === "collision";
        const min=g.boundingBox.min.toArray(),max=g.boundingBox.max.toArray();
        for (let i=0;i<3;i++) {
          low[i]=Math.min(low[i],min[i]); high[i]=Math.max(high[i],max[i]);
          if (proxy) { solidLow[i]=Math.min(solidLow[i],min[i]); solidHigh[i]=Math.max(solidHigh[i],max[i]); }
        }
        const primitive={attributes:{POSITION:accessor(g.attributes.position.array,"VEC3",{min,max}),
          NORMAL:accessor(g.attributes.normal.array,"VEC3")},indices:accessor(g.index.array,"SCALAR"),
          material:proxy ? proxyMaterial : Number(surface.material === "accent")};
        triangleCount+=g.index.count/3;
        const mesh=gltf.meshes.push({primitives:[primitive]})-1;
        gltf.scenes[0].nodes.push(gltf.nodes.length);
        gltf.nodes.push({name:surface.id+"-"+role,mesh,extras:{skimmerRole:proxy ? "SURFACE" : "DECORATION",
          collisionOnly:proxy,source:kinetic.source ?? "V2Wpro Topogenesis",license:"MIT",
          ...(proxy ? {motionSemantic:{version:1,id:surface.id,kind:"surface",capabilities:["glide","observe"]}} : {})}});
        g.dispose();
      }
    }
    for (const [i,socket] of kinetic.sockets.entries()) {
      gltf.scenes[0].nodes.push(gltf.nodes.length);
      gltf.nodes.push({name:socket.id,translation:socket.center,extras:{
        ...(i===0 || i===kinetic.sockets.length-1 ? {skimmerSocket:i===0 ? "entry":"exit"} : {}),
        motionSemantic:{version:1,id:socket.id,kind:"socket",capabilities:["guide","scout"]}}});
    }
  }
  const sockets = world.extensions.passageSockets;
  if (sockets?.version === 1) {
    for (const name of ["entry","exit"]) {
      const point = sockets[name];
      if (!Array.isArray(point) || point.length !== 3 ||
          !point.every(v => Number.isFinite(v) && Math.abs(v) <= 12000)) throw Error("Invalid passage socket");
      gltf.scenes[0].nodes.push(gltf.nodes.length);
      gltf.nodes.push({name,translation:point,extras:{skimmerSocket:name}});
    }
  }
  if (gltf.nodes.length >= 2500) throw Error("Exchange exceeds 2499 mesh nodes");
  if (Math.max(...solidHigh.map((n,i) => n - solidLow[i])) < 0.05) throw Error("Collision scene too small for recipient");
  if (triangleCount > 1250000 || high.some((n,i) => n - low[i] > 12000)) throw Error("Exchange exceeds recipient geometry limits");
  return finish();
}
