// Lab GLB encoding. Visual batches carry normals and UVs and are marked
// DECORATION; every collision solid is its own node with a unique surface id.
// No glTF extensions are used, so the shipped packed-GLB inspector accepts the
// result unchanged.
import { Box3, Color } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createGlbWriter } from "../../src/glb-writer.js";

const bounds = (box) => ({ min: box.min.toArray(), max: box.max.toArray() });

function document(generator) {
  return {
    asset: { version: "2.0", generator },
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [],
    buffers: [], bufferViews: [], accessors: [],
  };
}

function materialsFor(doc, palette) {
  doc.materials = Object.entries(palette).map(([name, spec]) => {
    const rgb = new Color(spec.color).toArray();
    const material = {
      name, doubleSided: true,
      emissiveFactor: rgb.map((c) => c * spec.glow),
      pbrMetallicRoughness: {
        baseColorFactor: [...rgb, 1], metallicFactor: 0, roughnessFactor: spec.roughness,
      },
    };
    if (spec.blend) material.alphaMode = "BLEND";
    return material;
  });
  return doc.materials.map((m) => m.name);
}

/** @param {{material: string, geometry: import("three").BufferGeometry}[]} skins */
export function encodeVisual(skins, palette, generator = "V2Wpro Morphogenesis Lab") {
  const doc = document(generator);
  const writer = createGlbWriter(doc);
  const names = materialsFor(doc, palette);
  const box = new Box3();
  const groups = [...new Set(skins.map((part) => part.material))];
  for (const material of groups) {
    const pieces = skins.filter((part) => part.material === material).map(({ geometry }) => {
      const mesh = geometry.index ? geometry.toNonIndexed() : geometry;
      for (const key of Object.keys(mesh.attributes)) {
        if (!["position", "normal", "uv"].includes(key)) mesh.deleteAttribute(key);
      }
      return mesh;
    });
    const merged = mergeGeometries(pieces);
    merged.computeBoundingBox();
    box.union(merged.boundingBox);
    const attributes = {
      POSITION: writer.accessor(merged.attributes.position.array, "VEC3", bounds(merged.boundingBox)),
      NORMAL: writer.accessor(merged.attributes.normal.array, "VEC3"),
      TEXCOORD_0: writer.accessor(merged.attributes.uv.array, "VEC2"),
    };
    const index = names.indexOf(material);
    if (index < 0) throw Error("Unknown lab finish " + material);
    const primitive = { attributes, material: index };
    doc.scenes[0].nodes.push(doc.nodes.push({
      name: "lab-" + material,
      mesh: doc.meshes.push({ primitives: [primitive] }) - 1,
      extras: { skimmerRole: "DECORATION" },
    }) - 1);
  }
  return { bytes: writer.finish(), bounds: bounds(box) };
}

/** @param {{id: string, role: string, geometry: import("three").BufferGeometry}[]} solids */
export function encodeCollision(solids, anchors = [], generator = "V2Wpro Morphogenesis Lab") {
  const doc = document(generator);
  const writer = createGlbWriter(doc);
  const box = new Box3();
  for (const { id, role, geometry } of solids) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox);
    const attributes = { POSITION: writer.accessor(geometry.attributes.position.array, "VEC3", bounds(geometry.boundingBox)) };
    const primitive = { attributes };
    if (geometry.index) primitive.indices = writer.accessor(geometry.index.array, "SCALAR");
    doc.scenes[0].nodes.push(doc.nodes.push({
      name: id,
      mesh: doc.meshes.push({ primitives: [primitive] }) - 1,
      extras: { skimmerRole: role, collisionOnly: true, surfaceId: id },
    }) - 1);
  }
  for (const { position, ...semantic } of anchors) {
    doc.scenes[0].nodes.push(doc.nodes.push({
      name: semantic.id, translation: position, extras: { motionSemantic: { version: 1, ...semantic } },
    }) - 1);
  }
  return { bytes: writer.finish(), bounds: bounds(box) };
}
