// 一次性脚本：生成 public/defaultAvatar.png（256x256，圆底人形剪影，与 default-avatar.svg 同形）
// 不依赖任何图像库 —— 手写 PNG（zlib store 块 + CRC），Node 内置即可运行。
// 用法：node .temp/gen-default-avatar/gen-png.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SIZE = 256;
const CX = SIZE / 2;
const R = SIZE / 2;

// 采样子区域：头(圆心 128,96 半径 44) + 肩(半圆,圆心 128,208 半径 72，取上半)
// 背景透明，前景深灰 #555（与 default-avatar.svg 的填充色一致观感）
const inAvatar = (x, y) => {
  const head = (x - 128) ** 2 + (y - 96) ** 2 <= 44 ** 2;
  const shoulder = y >= 150 && y <= 224 && (x - 128) ** 2 + (y - 224) ** 2 <= 76 ** 2;
  return head || shoulder;
};

// RGBA 像素（每行前加 filter byte 0）
const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (SIZE * 4 + 1);
  raw[rowStart] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    // 圆形底：淡灰 #2e2e2e
    const inCircle = (x - CX) ** 2 + (y - R) ** 2 <= R ** 2;
    const o = rowStart + 1 + x * 4;
    if (!inCircle) continue; // 透明
    raw[o] = 0x2e; raw[o + 1] = 0x2e; raw[o + 2] = 0x2e; raw[o + 3] = 0xff;
    if (inAvatar(x, y)) {
      raw[o] = 0x9e; raw[o + 1] = 0x9e; raw[o + 2] = 0x9e; // 人形浅灰
    }
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // color type: RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);

const out = fileURLToPath(new URL('../../frontApps/apps/admin/public/defaultAvatar.png', import.meta.url));
writeFileSync(out, png);
console.log('written', out, png.length, 'bytes');
