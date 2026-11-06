import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import { optimizeImageFile, shouldOptimize, MIN_OPTIMIZE_BYTES } from '@/utils/imageOptimize'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：sharp 本地文件管线全程不应触网
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/**
 * 步骤 5 自测：sharp 图片压缩管线单测（node:test + tsx）
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/utils/imageOptimize.test.ts）
 *
 * 测试图目录锚定 backend/.temp/image-opt-test/（用 __dirname 定位，不依赖运行 cwd），
 * 测试内生成、结束清理，不在源码目录留任何文件。
 */

/** 测试图根目录：backend/.test/crossPlatformBackend/unit/utils → 上溯 4 级到 backend/.temp */
const TEST_DIR = path.join(__dirname, '../../../../.temp/image-opt-test')

/** 三张源图目标体积（字节）：文档要求 jpeg 300KB / png 1MB / webp 300KB */
const TARGETS = { jpeg: 300 * 1024, png: 1024 * 1024, webp: 300 * 1024 } as const

/**
 * 生成随机噪声测试图（纯色图压缩后过小，噪声图才能撑起目标体积）
 * 从 1200x900 起，体积不足时按 1.5 倍扩大重试，直到 ≥ targetBytes
 */
async function genNoisyImage(
  filePath: string,
  format: 'jpeg' | 'png' | 'webp',
  targetBytes: number
): Promise<number> {
  let w = 1200
  let h = 900
  for (let attempt = 0; attempt < 6; attempt++) {
    const raw = Buffer.alloc(w * h * 3)
    for (let i = 0; i < raw.length; i++) raw[i] = Math.floor(Math.random() * 256)
    let img = sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    if (format === 'jpeg') img = img.jpeg({ quality: 95 })
    else if (format === 'png') img = img.png({ compressionLevel: 0 })
    else img = img.webp({ quality: 95 })
    const info = await img.toFile(filePath)
    if (info.size >= targetBytes) return info.size
    w = Math.round(w * 1.5)
    h = Math.round(h * 1.5)
  }
  throw new Error(`测试图生成未达目标体积: ${filePath}`)
}

/**
 * 复制源图到独立工作文件后再压缩
 * optimizeImageFile 是原地替换，每个用例用独立副本避免互相干扰
 */
async function optimizeCopy(srcName: string, workName: string) {
  const src = path.join(TEST_DIR, srcName)
  const work = path.join(TEST_DIR, workName)
  await fs.copyFile(src, work)
  const result = await optimizeImageFile(work)
  return { work, result }
}

before(async () => {
  await fs.mkdir(TEST_DIR, { recursive: true })
  // 生成三张源图（jpeg 300KB / png 1MB / webp 300KB）
  await genNoisyImage(path.join(TEST_DIR, 'src.jpeg'), 'jpeg', TARGETS.jpeg)
  await genNoisyImage(path.join(TEST_DIR, 'src.png'), 'png', TARGETS.png)
  await genNoisyImage(path.join(TEST_DIR, 'src.webp'), 'webp', TARGETS.webp)
})

after(async () => {
  // Windows 下新写入的文件可能被杀毒/索引服务瞬时锁定导致 EBUSY，
  // 重试退避几次；仍失败只警告不抛错（清理失败不应影响测试结论，留待下次覆盖）
  for (let i = 0; i < 5; i++) {
    try {
      await fs.rm(TEST_DIR, { recursive: true, force: true })
      return
    } catch {
      await new Promise(resolve => setTimeout(resolve, 300))
    }
  }
  console.warn(`[imageOptimize.test] 测试目录清理失败（Windows 文件瞬时锁定），残留于 ${TEST_DIR}`)
})

test('jpeg：≥100KB 图片被压缩且体积变小、格式不变、产物可再读', async () => {
  const { work, result } = await optimizeCopy('src.jpeg', 'work.jpeg')
  assert.ok(result.after < result.before, `jpeg 压缩应变小 before=${result.before} after=${result.after}`)
  const meta = await sharp(await fs.readFile(work)).metadata()
  assert.equal(meta.format, 'jpeg', '格式应保持 jpeg')
  assert.ok(meta.width && meta.height, '产物应可被 sharp 正常读取')
  console.log(`[实测] jpeg before=${result.before} after=${result.after} 压缩率=${((1 - result.after / result.before) * 100).toFixed(1)}%`)
})

test('png：≥100KB 图片被压缩且体积变小、格式不变、产物可再读', async () => {
  const { work, result } = await optimizeCopy('src.png', 'work.png')
  assert.ok(result.after < result.before, `png 压缩应变小 before=${result.before} after=${result.after}`)
  const meta = await sharp(await fs.readFile(work)).metadata()
  assert.equal(meta.format, 'png', '格式应保持 png')
  assert.ok(meta.width && meta.height, '产物应可被 sharp 正常读取')
  console.log(`[实测] png before=${result.before} after=${result.after} 压缩率=${((1 - result.after / result.before) * 100).toFixed(1)}%`)
})

test('webp：≥100KB 图片被压缩且体积变小、格式不变、产物可再读', async () => {
  const { work, result } = await optimizeCopy('src.webp', 'work.webp')
  assert.ok(result.after < result.before, `webp 压缩应变小 before=${result.before} after=${result.after}`)
  const meta = await sharp(await fs.readFile(work)).metadata()
  assert.equal(meta.format, 'webp', '格式应保持 webp')
  assert.ok(meta.width && meta.height, '产物应可被 sharp 正常读取')
  console.log(`[实测] webp before=${result.before} after=${result.after} 压缩率=${((1 - result.after / result.before) * 100).toFixed(1)}%`)
})

test('超 2000px 的图片先等比缩小到 2000px 内（inside 不裁切、不放大小图）', async () => {
  // 生成 2400x1600 噪声图（>100KB 才会进压缩流程）
  const raw = Buffer.alloc(2400 * 1600 * 3)
  for (let i = 0; i < raw.length; i++) raw[i] = Math.floor(Math.random() * 256)
  const big = path.join(TEST_DIR, 'big.jpeg')
  const info = await sharp(raw, { raw: { width: 2400, height: 1600, channels: 3 } })
    .jpeg({ quality: 90 })
    .toFile(big)
  assert.ok(info.size >= MIN_OPTIMIZE_BYTES, `测试大图体积应 ≥100KB，实际 ${info.size}`)

  const result = await optimizeImageFile(big)
  assert.ok(result.after < result.before, `缩小+压缩应变小 before=${result.before} after=${result.after}`)
  const meta = await sharp(await fs.readFile(big)).metadata()
  assert.ok((meta.width || 0) <= 2000, `宽应 ≤2000，实际 ${meta.width}`)
  assert.ok((meta.height || 0) <= 2000, `高应 ≤2000，实际 ${meta.height}`)
})

test('小于 100KB 的小图直接跳过，返回原尺寸', async () => {
  // 64x64 纯色 jpeg，仅几 KB
  const small = path.join(TEST_DIR, 'small.jpeg')
  await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 200, g: 100, b: 50 } } })
    .jpeg()
    .toFile(small)
  const statBefore = await fs.stat(small)
  assert.ok(statBefore.size < MIN_OPTIMIZE_BYTES, '前置条件：小图应 <100KB')

  const result = await optimizeImageFile(small)
  assert.equal(result.before, statBefore.size, 'before 应等于原体积')
  assert.equal(result.after, result.before, '小图应跳过（after === before）')
})

test('纯文本假 .jpg：不抛错且返回原尺寸（sharp 解析失败兜底）', async () => {
  // 体积 >100KB 才能越过体积闸门、覆盖 sharp 解析失败分支
  const fake = path.join(TEST_DIR, 'fake.jpeg')
  const text = '这不是一张图片，只是用来伪装的纯文本内容。'.repeat(2600)
  await fs.writeFile(fake, text, 'utf8')
  const statBefore = await fs.stat(fake)
  assert.ok(statBefore.size >= MIN_OPTIMIZE_BYTES, '前置条件：假图应 ≥100KB')

  const result = await optimizeImageFile(fake)
  assert.equal(result.before, statBefore.size, 'before 应等于原体积')
  assert.equal(result.after, result.before, '解析失败应跳过（after === before）')
  // 原文件内容不应被破坏
  const content = await fs.readFile(fake, 'utf8')
  assert.equal(content.length, text.length, '假图原内容应保持不变')
})

test('shouldOptimize 纯函数：image/* 且 ≥100KB 才返回 true', () => {
  assert.equal(shouldOptimize('image/jpeg', 200 * 1024), true, 'jpeg 200KB → true')
  assert.equal(shouldOptimize('image/png', 100 * 1024), true, 'png 恰好 100KB → true')
  assert.equal(shouldOptimize('image/webp', 5 * 1024 * 1024), true, 'webp 5MB → true')
  assert.equal(shouldOptimize('image/png', 99 * 1024), false, 'png 99KB → false')
  assert.equal(shouldOptimize('text/plain', 1024 * 1024), false, '非 image mime → false')
  assert.equal(shouldOptimize(undefined, 1024 * 1024), false, 'mime 缺失 → false')
  assert.equal(shouldOptimize('image/jpeg', undefined), false, 'size 缺失 → false')
  assert.equal(shouldOptimize('image/jpeg', 0), false, 'size 为 0 → false')
})
