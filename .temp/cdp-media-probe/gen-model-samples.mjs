// 手写生成最小 3D 模型样本（本机无真实 3D 资产）：单三角形 glb + 二进制 stl
// 用法：node gen-model-samples.mjs  → 输出到 C:/Users/andes/AppData/Local/Temp/zcode-media/
import { writeFileSync, mkdirSync } from 'node:fs'

const OUT = 'C:/Users/andes/AppData/Local/Temp/zcode-media'
mkdirSync(OUT, { recursive: true })

// ---- glb：glTF 2.0 binary，单三角形（3 顶点 float32） ----
const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
const binData = Buffer.from(positions.buffer)
const gltf = {
  asset: { version: '2.0' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'tri' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 4 }] }],
  accessors: [
    {
      bufferView: 0,
      componentType: 5126, // FLOAT
      count: 3,
      type: 'VEC3',
      min: [0, 0, 0],
      max: [1, 1, 0],
    },
  ],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: binData.length }],
  buffers: [{ byteLength: binData.length }],
}
const jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8')
// 规范坑：JSON chunk 的 pad 必须是空格 0x20（BIN chunk 才允许 0x00），否则 JSON.parse 报错
const pad4 = (n) => (4 - (n % 4)) % 4
const jsonPad = Buffer.alloc(pad4(jsonBuf.length), 0x20)
const binPad = Buffer.alloc(pad4(binData.length))
const jsonLen = jsonBuf.length + jsonPad.length
const binLen = binData.length + binPad.length
const total = 12 + 8 + jsonLen + 8 + binLen
const header = Buffer.alloc(12)
header.writeUInt32LE(0x46546c67, 0) // 'glTF'
header.writeUInt32LE(2, 4)
header.writeUInt32LE(total, 8)
const jsonHeader = Buffer.alloc(8)
jsonHeader.writeUInt32LE(jsonLen, 0)
jsonHeader.writeUInt32LE(0x4e4f534a, 4) // 'JSON'
const binHeader = Buffer.alloc(8)
binHeader.writeUInt32LE(binLen, 0)
binHeader.writeUInt32LE(0x004e4942, 8 - 4) // 'BIN\0'
const glb = Buffer.concat([header, jsonHeader, jsonBuf, jsonPad, binHeader, binData, binPad])
writeFileSync(`${OUT}/triangle.glb`, glb)
console.log('triangle.glb:', glb.length, 'bytes')

// ---- 二进制 stl：单三角形（80B header + 4B count + 50B/三角形：法线 12 + 3 顶点 36 + attr 2） ----
const stl = Buffer.alloc(84 + 50)
stl.write('zcode minimal triangle', 0, 'ascii')
stl.writeUInt32LE(1, 80)
let off = 84
for (const [x, y, z] of [
  [0, 0, 1], // 法线
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0], // 3 顶点
]) {
  stl.writeFloatLE(x, off)
  stl.writeFloatLE(y, off + 4)
  stl.writeFloatLE(z, off + 8)
  off += 12
}
stl.writeUInt16LE(0, off)
writeFileSync(`${OUT}/triangle.stl`, stl)
console.log('triangle.stl:', stl.length, 'bytes')

// ---- 损坏 glb（文本假文件）与假 fbx（验 hex 兜底） ----
writeFileSync(`${OUT}/fake-corrupt.glb`, Buffer.alloc(512, 0x41))
writeFileSync(`${OUT}/fake.fbx`, Buffer.alloc(256, 0x42))
console.log('fake-corrupt.glb / fake.fbx written')
