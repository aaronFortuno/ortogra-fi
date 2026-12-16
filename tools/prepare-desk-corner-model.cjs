// Extract the seated scene from the original Blender export. Keep the archive's
// file intact and copy the selected vertex/index buffers without re-encoding.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const dir = path.join(__dirname, '../assets/desk');
const source = fs.readFileSync(path.join(dir, 'escriptori.glb'));
const jsonSize = source.readUInt32LE(12);
const doc = JSON.parse(source.subarray(20, 20 + jsonSize));
const binary = source.subarray(28 + jsonSize);
assert.equal(doc.asset.version, '2.0');
assert.equal(doc.scenes.length, 1);
assert.equal(doc.buffers.length, 1);
assert(!doc.animations && !doc.skins && !doc.extensionsUsed, 'Review new GLB dependencies before extracting');

const props = ['Pothos', 'PencilCup', 'LooseWorksheet_1', 'DeskStapler', 'LoosePencil'];
const roots = [];
const retained = new Set();
function visit(index) {
  if (retained.has(index)) return;
  retained.add(index);
  const node = doc.nodes[index];
  if (node.name === 'PencilCup') {
    // The corner builds the cup and pencils in code at this anchor.
    delete node.children;
    delete node.mesh;
  }
  for (const child of node.children || []) visit(child);
}
doc.nodes.forEach((node, i) => {
  if (node.name?.startsWith('Item_') || props.includes(node.name)) {
    roots.push(i);
    visit(i);
  }
});
for (const name of props) assert(roots.some(i => doc.nodes[i].name === name), 'Missing ' + name);

// Keep source order so shared meshes/materials still share one reference.
function compact(key, keep) {
  const remap = new Map();
  doc[key] = doc[key].filter((_, i) => {
    if (!keep.has(i)) return false;
    remap.set(i, remap.size);
    return true;
  });
  return i => {
    assert(remap.has(i), 'Missing ' + key + ' index ' + i);
    return remap.get(i);
  };
}
const nodeIndex = compact('nodes', retained);
doc.scenes[0].nodes = roots.map(nodeIndex);
const meshIndex = compact('meshes', new Set(doc.nodes.map(n => n.mesh)));
for (const node of doc.nodes) {
  if (node.children) node.children = node.children.map(nodeIndex);
  if (node.mesh !== undefined) node.mesh = meshIndex(node.mesh);
}
const primitives = doc.meshes.flatMap(m => m.primitives);
const materialIndex = compact('materials', new Set(primitives.map(p => p.material)));
const accessorIndex = compact('accessors', new Set(primitives.flatMap(p => [p.indices, ...Object.values(p.attributes)])));
for (const p of primitives) {
  assert(!p.targets, 'Morph targets need their own accessors');
  p.material = materialIndex(p.material);
  if (p.indices !== undefined) p.indices = accessorIndex(p.indices);
  for (const key in p.attributes) p.attributes[key] = accessorIndex(p.attributes[key]);
}
// The runtime replaces this embedded copy with the shared PBR oak map.
for (const m of doc.materials) if (m.name === 'Oak_Prop') delete m.pbrMetallicRoughness.baseColorTexture;
assert(!JSON.stringify(doc.materials).includes('Texture'), 'Unexpected texture reference');
delete doc.samplers;
delete doc.images;
delete doc.textures;
const viewIndex = compact('bufferViews', new Set(doc.accessors.map(a => a.bufferView)));
for (const a of doc.accessors) {
  assert(!a.sparse, 'Sparse accessors need additional views');
  a.bufferView = viewIndex(a.bufferView);
}

const padding = n => (4 - n % 4) % 4;
const blocks = [];
let offset = 0;
for (const view of doc.bufferViews) {
  const start = view.byteOffset || 0;
  assert(start + view.byteLength <= binary.length);
  blocks.push(binary.subarray(start, start + view.byteLength), Buffer.alloc(padding(view.byteLength)));
  view.byteOffset = offset;
  offset += view.byteLength + padding(view.byteLength);
}
doc.buffers[0].byteLength = offset;
const text = Buffer.from(JSON.stringify(doc));
const json = Buffer.concat([text, Buffer.alloc(padding(text.length), 32)]);
const header = Buffer.from(source.subarray(0, 20));
header.writeUInt32LE(28 + json.length + offset, 8);
header.writeUInt32LE(json.length, 12);
const chunk = Buffer.from(source.subarray(20 + jsonSize, 28 + jsonSize));
chunk.writeUInt32LE(offset, 0);
const model = Buffer.concat([header, json, chunk, ...blocks]);
fs.writeFileSync(path.join(dir, 'corner.glb'), model);
console.log('corner.glb:', model.length, 'bytes (original:', source.length + ')');
