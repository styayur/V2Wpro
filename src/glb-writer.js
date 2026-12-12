// Both the legacy exchange and hybrid package write aligned, self-contained GLB 2 files.
export function createGlbWriter(gltf) {
  const parts = [];
  let byteLength = 0;
  function bufferViewBytes(array) {
    const start = byteLength;
    const data = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    const padding = new Uint8Array((4 - data.length % 4) % 4);
    parts.push(data, padding);
    byteLength += data.length + padding.length;
    return gltf.bufferViews.push({ buffer: 0, byteOffset: start, byteLength: data.length }) - 1;
  }
  function accessor(array, type, bounds) {
    const bufferView = bufferViewBytes(array);
    const width = {SCALAR:1,VEC2:2,VEC3:3}[type];
    return gltf.accessors.push({ bufferView, componentType: width === 1 ? (array instanceof Uint32Array ? 5125 : 5123) : 5126,
      count: array.length / width, type, ...bounds }) - 1;
  }
  function finish() {
    gltf.buffers.push({ byteLength });
    const json = new TextEncoder().encode(JSON.stringify(gltf));
    const padded = Math.ceil(json.length / 4) * 4;
    const result = new Uint8Array(28 + padded + byteLength);
    const view = new DataView(result.buffer);
    const uint = (offset,n) => view.setUint32(offset,n,true);
    uint(0,0x46546c67);
    uint(4,2);
    uint(8,result.length);
    uint(12,padded);
    uint(16,0x4e4f534a);
    result.fill(32,20,20+padded);
    result.set(json,20);
    uint(20+padded,byteLength);
    uint(24+padded,0x004e4942);
    let offset = 28+padded;
    for (const part of parts) {
      result.set(part,offset);
      offset += part.length;
    }
    return result;
  }
  return { accessor, bufferViewBytes, finish };
}
