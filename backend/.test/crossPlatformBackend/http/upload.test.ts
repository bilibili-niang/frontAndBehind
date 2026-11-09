/**
 * http 层：Upload controller（src/controller/Upload/index.ts）
 *
 * 覆盖 sharp 图片压缩管线的端到端契约（步骤 5 管线的消费侧验证）：
 * ①≥100KB jpeg 上传 → 200 + optimized:true + beforeSize>磁盘产物体积 + url/uri 契约 + 产物可访问；
 * ②<100KB 小图 → 不回填 optimized（跳过形态）；③批量上传大小混合 → 数组逐项断言；
 * ④兼容老路径 /null-cornerstone-system/upload/image → 200。
 * 上传文件落盘 apps/crossPlatformBackend/upload/，after 按 uri 清理（幂等）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/upload.test.ts）
 */
import { test, before, after } from 'node:test'
import path from 'path'
import fs from 'fs/promises'
import sharp from 'sharp'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

/** 上传目录与 app/index.ts 保持一致：path.join(__dirname, '../upload') = src/upload（cwd=apps/crossPlatformBackend） */
const UPLOAD_DIR = path.resolve(process.cwd(), 'src/upload')
/** 测试临时图目录（backend/.temp 下，测试内生成、结束清理） */
const TEMP_DIR = path.resolve(process.cwd(), '../../.temp/http-upload')

/** 本文件上传产生的磁盘文件名（uri），after 统一清理 */
const uploadedUris: string[] = []

/** 生成噪声测试图（≥100KB 才触发压缩管线） */
async function genJpeg(filePath: string, w: number, h: number, targetBytes: number): Promise<Buffer> {
  let width = w
  let height = h
  for (let i = 0; i < 5; i++) {
    const raw = Buffer.alloc(width * height * 3)
    for (let j = 0; j < raw.length; j++) raw[j] = Math.floor(Math.random() * 256)
    const buf = await sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 95 }).toBuffer()
    if (buf.length >= targetBytes) {
      await fs.writeFile(filePath, buf)
      return buf
    }
    width = Math.round(width * 1.5)
    height = Math.round(height * 1.5)
  }
  throw new Error(`测试图生成未达目标体积：${filePath}`)
}

after(async () => {
  // 清理上传目录中本文件产生的文件 + 临时图目录（幂等）
  for (const uri of uploadedUris) {
    await fs.unlink(path.join(UPLOAD_DIR, uri)).catch(() => {})
  }
  await fs.rm(TEMP_DIR, { recursive: true, force: true }).catch(() => {})
})

test('① POST /upload/image ≥100KB jpeg → 200 + optimized:true + beforeSize>size + 产物可访问', async () => {
  await fs.mkdir(TEMP_DIR, { recursive: true })
  const bigPath = path.join(TEMP_DIR, 't14d-big.jpeg')
  const buf = await genJpeg(bigPath, 800, 600, 100 * 1024)

  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/upload/image')
    .set('Accept', 'application/json')
    .attach('file', bigPath, { filename: 't14d-big.jpeg', contentType: 'image/jpeg' })

  assert.equal(res.status, 200, `上传应成功：${JSON.stringify(res.body).slice(0, 200)}`)
  assertEnvelope(res.body)
  const data = res.body.data ?? {}
  assert.ok(typeof data.url === 'string' && data.url.startsWith('/upload/'), 'url 应为 /upload/ 形态')
  assert.ok(typeof data.uri === 'string' && data.uri.length > 0, 'uri 应为磁盘文件名')
  assert.equal(data.optimized, true, `≥100KB jpeg 应触发压缩回填 optimized，实际 data=${JSON.stringify(data)}`)
  assert.equal(typeof data.beforeSize, 'number', '应回填压缩前体积 beforeSize')

  // 已知缺陷（文档 §12）：响应里的 size 仍是上传原始体积（未刷新为压缩后体积），
  // 因此压缩效果以磁盘产物体积为准，不改业务代码。
  uploadedUris.push(data.uri)
  const diskStat = await fs.stat(path.join(UPLOAD_DIR, data.uri))
  assert.ok(
    diskStat.size < data.beforeSize,
    `磁盘产物(${diskStat.size}) 应小于压缩前体积(${data.beforeSize})`
  )

  // 产物可访问：GET /upload/<uri> → 200
  const staticRes = await request(app.callback()).get(`/upload/${data.uri}`)
  assert.equal(staticRes.status, 200, '压缩后的文件应可通过 /upload/ 静态路径访问')
})

test('② POST /upload/image <100KB 小图 → 200 且不回填 optimized（跳过形态）', async () => {
  await fs.mkdir(TEMP_DIR, { recursive: true })
  const smallPath = path.join(TEMP_DIR, 't14d-small.jpeg')
  await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 120, g: 80, b: 40 } } })
    .jpeg()
    .toFile(smallPath)

  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/upload/image')
    .set('Accept', 'application/json')
    .attach('file', smallPath, { filename: 't14d-small.jpeg', contentType: 'image/jpeg' })

  assert.equal(res.status, 200)
  const data = res.body.data ?? {}
  assert.equal(data.optimized, undefined, '小图不触发压缩，不应回填 optimized')
  assert.equal(data.beforeSize, undefined, '小图不触发压缩，不应回填 beforeSize')
  uploadedUris.push(data.uri)
})

test('③ POST /upload/batch 大小混合两文件 → 200 数组逐项断言（大图 optimized，小图无）', async () => {
  await fs.mkdir(TEMP_DIR, { recursive: true })
  const bigPath = path.join(TEMP_DIR, 't14d-b2.jpeg')
  await genJpeg(bigPath, 800, 600, 100 * 1024)
  const smallPath = path.join(TEMP_DIR, 't14d-s2.jpeg')
  await sharp({ create: { width: 50, height: 50, channels: 3, background: { r: 10, g: 200, b: 100 } } })
    .jpeg()
    .toFile(smallPath)

  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/upload/batch')
    .set('Accept', 'application/json')
    .attach('files', bigPath, { filename: 't14d-b2.jpeg', contentType: 'image/jpeg' })
    .attach('files', smallPath, { filename: 't14d-s2.jpeg', contentType: 'image/jpeg' })

  assert.equal(res.status, 200)
  const list = res.body.data
  assert.ok(Array.isArray(list) && list.length === 2, '批量上传应返回 2 项数组')
  const bigItem = list.find((x: { filename?: string }) => x.filename === 't14d-b2.jpeg')
  const smallItem = list.find((x: { filename?: string }) => x.filename === 't14d-s2.jpeg')
  assert.ok(bigItem, '大图项应存在')
  assert.equal(bigItem.optimized, true, '批量中 ≥100KB 的图同样应回填 optimized:true')
  assert.ok(typeof bigItem.beforeSize === 'number' && bigItem.beforeSize > 0, '批量大图应回填 beforeSize')
  const bigDiskStat = await fs.stat(path.join(UPLOAD_DIR, bigItem.uri))
  assert.ok(
    bigDiskStat.size < bigItem.beforeSize,
    `批量大图磁盘产物(${bigDiskStat.size}) 应小于压缩前体积(${bigItem.beforeSize})`
  )
  assert.ok(smallItem, '小图项应存在')
  assert.equal(smallItem.optimized, undefined, '批量中小图不应回填 optimized')
  for (const item of list) uploadedUris.push(item.uri)
})

test('④ 兼容老路径 POST /null-cornerstone-system/upload/image → 200 同契约', async () => {
  await fs.mkdir(TEMP_DIR, { recursive: true })
  const bigPath = path.join(TEMP_DIR, 't14d-legacy.jpeg')
  await genJpeg(bigPath, 800, 600, 100 * 1024)

  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/null-cornerstone-system/upload/image')
    .set('Accept', 'application/json')
    .attach('file', bigPath, { filename: 't14d-legacy.jpeg', contentType: 'image/jpeg' })

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  const data = res.body.data ?? {}
  assert.equal(data.optimized, true, '兼容路径同样走压缩管线')
  uploadedUris.push(data.uri)
})
