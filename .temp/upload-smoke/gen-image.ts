import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const dir = here
  fs.mkdirSync(dir, { recursive: true })
  // 高熵噪声图：体积大，能过 100KB 闸门
  const noise = Buffer.alloc(400 * 300 * 3)
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 7919) % 256
  const buf = await sharp(noise, { raw: { width: 400, height: 300, channels: 3 } })
    .jpeg({ quality: 95 })
    .toBuffer()
  fs.writeFileSync(path.join(dir, 'test.jpg'), buf)
  console.log('TEST_IMG_OK', buf.length, 'bytes')
}

main().catch((e) => {
  console.error('GEN_FAILED', e?.message || e)
  process.exit(1)
})
