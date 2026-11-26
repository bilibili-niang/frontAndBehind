import path from 'node:path'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
process.chdir(appDir)
// 先把 .env 装进 process.env（后端 config/db.ts 从 process.env 读凭据，必须在 import service 之前）
const envText = readFileSync(path.join(appDir, '.env'), 'utf8')
for (const line of envText.split(/\r?\n/)) {
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
    const i = line.indexOf('=')
    const k = line.slice(0, i).trim()
    const v = line.slice(i + 1).trim()
    if (!process.env[k]) process.env[k] = v
  }
}
const modPath = path.join(appDir, 'src/service/Share/ShareService/index.ts')
const { shareService } = await import(new URL('file:///' + modPath.replace(/\\/g, '/')).href)
const t0 = Date.now()
const data = await shareService.itemVersions('e:tmdb:940721')
const ms = Date.now() - t0
const json = JSON.stringify(data)
console.log('耗时:', ms + 'ms', '· 序列化大小:', (json.length / 1024 / 1024).toFixed(2) + ' MB (' + json.length + ' B)')
console.log('顶层字段:', Object.keys(data).join(', '))
const vs = data.versions || []
console.log('versions 数量:', vs.length)
if (vs.length) {
  const k = vs[0]
  console.log('单 version 字段:', Object.keys(k).join(', '))
  let biggest = { key: '', size: 0 }
  let total = 0
  for (const [key, val] of Object.entries(k)) {
    const s = JSON.stringify(val ?? '').length
    total += s
    if (s > biggest.size) biggest = { key, size: s }
  }
  console.log('单 version 序列化:', total, 'B · 最大字段:', biggest.key, biggest.size, 'B')
  // 全体累加各字段
  const sum: Record<string, number> = {}
  for (const v of vs) for (const [key, val] of Object.entries(v)) sum[key] = (sum[key] || 0) + JSON.stringify(val ?? '').length
  const sorted = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 6)
  console.log('全体 version 各字段累计(B) TOP6:', JSON.stringify(sorted))
}
process.exit(0)
