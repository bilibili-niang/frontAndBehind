/**
 * H.265 视频流 Demo 服务
 *
 * 能力：
 *  - GET /                 内置测试页（播放 / 能力检测 / Range 探测 / 带宽测速）
 *  - GET /api/videos       视频列表 + 编码元信息（ffprobe，按 mtime 缓存）
 *  - GET /video/:file      MP4/MKV 容器流，支持 HTTP Range（206 分段，可拖动进度条）
 *  - GET /raw/:file        H.265 裸流（Annex-B ES），支持 Range，供 WASM 软解播放器拉流
 *  - OPTIONS *             CORS 预检（允许前端 5174 等端口跨域直拉）
 *
 * 设计说明：
 *  - Range 仅支持单区间（多区间按 RFC 7233 可降级为 200 全量返回）
 *  - 越界 Range 返回 416，Content-Range 头使用星号形式（表示资源总大小）
 *  - 目录穿越防护：解析后路径必须仍在 videos/ 内，扩展名走白名单
 *
 * 启动：pnpm start   （默认端口 32665，可用 PORT 环境变量覆盖）
 */
import Koa from 'koa'
import Router from '@koa/router'
import { createReadStream, statSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VIDEOS_DIR = path.join(__dirname, 'videos')
const PUBLIC_DIR = path.join(__dirname, 'public')
const PORT = Number(process.env.PORT || 32665)

const execFileAsync = promisify(execFile)

/** 扩展名 → Content-Type / 分类（raw 表示裸流） */
const MIME = {
  '.mp4': { type: 'video/mp4', kind: 'container' },
  '.mkv': { type: 'video/x-matroska', kind: 'container' },
  '.h265': { type: 'video/h265', kind: 'raw' },
  '.hevc': { type: 'video/h265', kind: 'raw' },
  '.bin': { type: 'application/octet-stream', kind: 'raw' },
}

// ---------- ffprobe 元信息缓存（file + mtime 变化才重新探测） ----------
const probeCache = new Map()

async function probeVideo(file) {
  const full = path.join(VIDEOS_DIR, file)
  const mtime = statSync(full).mtimeMs
  const key = `${file}@${mtime}`
  if (probeCache.has(key)) return probeCache.get(key)

  let codec = null
  try {
    const { stdout } = await execFileAsync(ffprobeInstaller.path, [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=codec_name,codec_tag_string,width,height,avg_frame_rate:format=duration',
      '-of', 'json', full,
    ])
    const j = JSON.parse(stdout)
    const s = j.streams?.[0] ?? {}
    codec = {
      name: s.codec_name, tag: s.codec_tag_string,
      width: s.width, height: s.height, fps: s.avg_frame_rate,
      duration: Number(j.format?.duration || 0),
    }
  } catch { /* probe 失败不影响列出文件 */ }

  const info = {
    file,
    kind: MIME[path.extname(file).toLowerCase()].kind,
    size: statSync(full).size,
    mtime: statSync(full).mtime.toISOString(),
    codec,
  }
  probeCache.set(key, info)
  return info
}

// ---------- HTTP Range 解析与流式响应 ----------
function parseRange(header, size) {
  // 返回 { start, end } 或 null（非法/不支持时忽略 Range，按 200 全量处理）
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || '')
  if (!m || (m[1] === '' && m[2] === '')) return null
  let start, end
  if (m[1] === '') {            // bytes=-N → 最后 N 字节
    const n = Number(m[2])
    if (n === 0) return null
    start = Math.max(0, size - n)
    end = size - 1
  } else {
    start = Number(m[1])
    end = m[2] === '' ? size - 1 : Number(m[2])
    if (end >= size) end = size - 1
  }
  if (start > end || start >= size) return 'invalid'
  return { start, end }
}

function sendFileWithRange(ctx, file) {
  const ext = path.extname(file).toLowerCase()
  const meta = MIME[ext]
  if (!meta) {
    ctx.status = 415
    ctx.body = { code: 415, success: false, msg: `不支持的扩展名: ${ext}` }
    return
  }
  const full = path.join(VIDEOS_DIR, file)
  const size = statSync(full).size

  ctx.set('Accept-Ranges', 'bytes')
  ctx.set('Content-Type', meta.type)
  if (ext === '.h265' || ext === '.hevc') {
    ctx.set('Content-Disposition', `inline; filename="${file}"`)
  }

  const range = parseRange(ctx.get('Range'), size)
  if (range === 'invalid') {
    ctx.status = 416
    ctx.set('Content-Range', `bytes */${size}`)
    ctx.body = { code: 416, success: false, msg: 'Range 越界' }
    return
  }

  if (range) {
    ctx.status = 206
    ctx.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`)
    ctx.length = range.end - range.start + 1
    ctx.body = createReadStream(full, { start: range.start, end: range.end })
    console.log(`[206] ${file} bytes ${range.start}-${range.end}/${size}`)
  } else {
    ctx.status = 200
    ctx.length = size
    // HEAD 时同样赋 stream：Node 对 HEAD 请求自动丢弃 body 字节，仅发送响应头
    ctx.body = createReadStream(full)
    console.log(`[200] ${file} 全量 ${size} bytes`)
  }
}

// ---------- 路由 ----------
const app = new Koa()
const router = new Router()

app.use(async (ctx, next) => {
  ctx.set('Access-Control-Allow-Origin', '*')
  ctx.set('Access-Control-Allow-Headers', 'Range, Content-Type')
  ctx.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  if (ctx.method === 'OPTIONS') { ctx.status = 204; return }
  await next()
})

// 防目录穿越 + 文件存在性校验的公共入口
function resolveSafeFile(name) {
  const full = path.join(VIDEOS_DIR, decodeURIComponent(name))
  if (!full.startsWith(VIDEOS_DIR) || !existsSync(full)) return null
  return path.basename(full)
}

router.get('/', (ctx) => {
  ctx.type = 'html'
  ctx.body = createReadStream(path.join(PUBLIC_DIR, 'index.html'))
})

router.get('/api/videos', async (ctx) => {
  const { readdirSync } = await import('node:fs')
  const files = readdirSync(VIDEOS_DIR).filter((f) => MIME[path.extname(f).toLowerCase()])
  const list = await Promise.all(files.map(probeVideo))
  ctx.body = { code: 0, success: true, msg: 'ok', data: { records: list, total: list.length, current: 1, size: list.length } }
})

router.get('/video/:file', (ctx) => {
  const file = resolveSafeFile(ctx.params.file)
  if (!file) { ctx.status = 404; ctx.body = { code: 404, success: false, msg: '文件不存在' }; return }
  sendFileWithRange(ctx, file)
})

router.get('/raw/:file', (ctx) => {
  const file = resolveSafeFile(ctx.params.file)
  if (!file) { ctx.status = 404; ctx.body = { code: 404, success: false, msg: '文件不存在' }; return }
  if (MIME[path.extname(file).toLowerCase()].kind !== 'raw') {
    ctx.redirect(`/video/${file}`) // 容器文件请走 /video
    return
  }
  sendFileWithRange(ctx, file)
})

app.use(router.routes()).use(router.allowedMethods())

app.listen(PORT, () => {
  console.log(`\n[H265 Demo] 服务已启动: http://localhost:${PORT}`)
  console.log(`[H265 Demo] 视频目录: ${VIDEOS_DIR}\n`)
})
