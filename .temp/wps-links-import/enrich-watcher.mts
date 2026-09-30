/**
 * TMDB 富化守望器：轮询 chunk1（500 条）刮削完成 → 自动触发 chunk2（302 条）→ 等完成。
 * 完成判定：本批条目 id 的 matchStatus 全部脱离 pending。单批超时 5 小时兜底退出。
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/wps-links-import/enrich-watcher.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(dir, '../../backend/apps/crossPlatformBackend')
const req = createRequire(path.resolve(appDir, 'package.json'))
req('dotenv').config({ path: path.resolve(appDir, '.env.development') })

const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME, connectTimeout: 10_000,
})
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

const chunk1: string[] = JSON.parse(fs.readFileSync(path.join(dir, 'enrich-chunk-1.json'), 'utf8'))
const chunk2: string[] = JSON.parse(fs.readFileSync(path.join(dir, 'enrich-chunk-2.json'), 'utf8'))

const pendingCount = async (ids: string[]): Promise<number> => {
  const rows = await q(
    `SELECT COUNT(*) AS n FROM share_item WHERE matchStatus = 'pending' AND id IN (${ids.map(() => '?').join(',')})`,
    ids
  )
  return rows[0].n
}

const stats = async (ids: string[]) => {
  const rows = await q(
    `SELECT matchStatus, COUNT(*) AS n FROM share_item WHERE id IN (${ids.map(() => '?').join(',')}) GROUP BY matchStatus`,
    ids
  )
  return rows.map((r: any) => `${r.matchStatus}=${r.n}`).join(' ')
}

const waitForChunk = async (name: string, ids: string[], timeoutH: number) => {
  const deadline = Date.now() + timeoutH * 3600_000
  let last = -1
  while (Date.now() < deadline) {
    const pending = await pendingCount(ids)
    if (pending !== last) {
      console.log(`[${ts()}] ${name}: pending=${pending}/${ids.length} | ${await stats(ids)}`)
      last = pending
    }
    if (pending === 0) return true
    await sleep(120_000)
  }
  console.log(`[${ts()}] ${name}: 超时 ${timeoutH}h 退出`)
  return false
}

// chunk1 已由上一轮触发（jobId=a8b85dc7…），直接等
const ok1 = await waitForChunk('chunk1', chunk1, 5)

// chunk2 触发（全局单任务锁，必须等 chunk1 完成后才受理）
let ok2 = false
if (ok1) {
  const login = await fetch('http://localhost:3279/api/user/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }),
  }).then(r => r.json() as any)
  const token = login?.data?.token
  if (!token) {
    console.log(`[${ts()}] 登录失败，无法触发 chunk2`)
  } else {
    const resp = await fetch('http://localhost:3279/api/admin/share/items/enrich', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Blade-Auth': token },
      body: JSON.stringify({ ids: chunk2 }),
    }).then(r => r.json() as any)
    console.log(`[${ts()}] chunk2 触发:`, resp?.msg)
    if (resp?.success && (resp?.data?.jobId || resp?.data?.reused)) {
      ok2 = await waitForChunk('chunk2', chunk2, 5)
    }
  }
}

const all = [...chunk1, ...chunk2]
console.log(`[${ts()}] 终态: chunk1=${ok1 ? '完成' : '未完'} chunk2=${ok2 ? '完成' : '未完'} | ${await stats(all)}`)
await conn.end()
process.exit(0)
