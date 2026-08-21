/**
 * 端到端自检脚本：覆盖测试页依赖的全部接口与 Range 边界场景
 *
 * 前置：服务已启动（pnpm start）
 * 用法：node scripts/verify.mjs   （默认 http://localhost:32665）
 */
const BASE = process.env.BASE_URL || 'http://localhost:32665'

let passed = 0, failed = 0
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`) }
  else { failed++; console.log(`  ✗ ${name} ${detail}`) }
}

async function req(path, init) {
  const res = await fetch(BASE + path, init)
  return res
}

console.log(`自检目标: ${BASE}\n`)

// 1. 列表接口
{
  const res = await req('/api/videos')
  const j = await res.json()
  check('GET /api/videos 返回 200 且 success', res.status === 200 && j.success === true)
  check('列表含 records/total 字段（项目响应契约）', Array.isArray(j.data?.records) && j.data.total === j.data.records.length)
  check('存在 H.265 MP4 源且 codec 为 hevc/hvc1', j.data.records.some(v => v.file.endsWith('.mp4') && v.codec?.name === 'hevc' && v.codec?.tag === 'hvc1'))
  check('存在裸流源', j.data.records.some(v => v.kind === 'raw'))
}

// 2. MP4 Range 场景
{
  const head = await req('/video/test-720p-h265.mp4', { method: 'HEAD' })
  const total = Number(head.headers.get('content-length'))
  check('HEAD 返回 200 + Content-Length + Accept-Ranges', head.status === 200 && total > 0 && head.headers.get('accept-ranges') === 'bytes')

  const full = await req('/video/test-720p-h265.mp4')
  check('无 Range 返回 200 全量', full.status === 200 && Number(full.headers.get('content-length')) === total)

  const r1 = await req('/video/test-720p-h265.mp4', { headers: { Range: 'bytes=0-1023' } })
  const cr1 = r1.headers.get('content-range') || ''
  check('bytes=0-1023 → 206 + Content-Range', r1.status === 206 && cr1 === `bytes 0-1023/${total}` && (await r1.arrayBuffer()).byteLength === 1024)

  const r2 = await req('/video/test-720p-h265.mp4', { headers: { Range: 'bytes=-500' } })
  const cr2 = r2.headers.get('content-range') || ''
  check('bytes=-500 → 206 尾部 500 字节', r2.status === 206 && cr2 === `bytes ${total - 500}-${total - 1}/${total}` && (await r2.arrayBuffer()).byteLength === 500)

  const r3 = await req('/video/test-720p-h265.mp4', { headers: { Range: `bytes=${total + 100}-` } })
  check('越界 Range → 416', r3.status === 416)

  const r4 = await req('/video/test-720p-h265.mp4', { headers: { Range: 'bytes=abc' } })
  check('非法 Range 忽略 → 200 全量', r4.status === 200)

  const r5 = await req('/video/test-720p-h265.mp4', { headers: { Range: 'bytes=0-1,5-6' } })
  check('多区间降级 → 200 全量', r5.status === 200)
}

// 3. 裸流场景
{
  const r = await req('/raw/test-720p-h265.h265', { headers: { Range: 'bytes=0-4095' } })
  check('裸流 Range → 206 + Content-Type video/h265', r.status === 206 && r.headers.get('content-type') === 'video/h265')

  const mp4ViaRaw = await req('/raw/test-720p-h265.mp4', { redirect: 'manual' })
  check('容器文件走 /raw 重定向到 /video', mp4ViaRaw.status === 302)
}

// 4. 安全与异常
{
  const r1 = await req('/video/not-exist.mp4')
  check('不存在文件 → 404 JSON', r1.status === 404 && (await r1.json()).success === false)

  const r2 = await req('/video/' + encodeURIComponent('../package.json'))
  check('目录穿越被拦截（../package.json → 404）', r2.status === 404)
}

// 5. 测试页
{
  const r = await req('/')
  const html = await r.text()
  check('测试页返回 200 text/html 且含播放器脚本', r.status === 200 && html.includes('<video') && html.includes('api/videos'))
}

console.log(`\n结果: ${passed} 通过, ${failed} 失败`)
// 不用 process.exit 立即退出：Windows 下 fetch keep-alive 句柄未关闭会触发 libuv 断言
process.exitCode = failed ? 1 : 0
