/**
 * 导入资源死链复检+硬删除（2026-10-05）
 *
 * 范围：sourceType='import' + linkStatus IN (0,3) + 无真树 + 未软删（09-30 excel 导入波次
 * 的「待检测」滞留资源，用户确认走复检硬删管线——先备份 .temp/tree-dead-purge/backup/import-unchecked-*.sql.gz）
 *
 * 流程同 purge.mts：50 条一 chunk → link-check 复检 → 仅「复检后仍 linkStatus=2 且检查时间新鲜」
 * 的软删 + 批量硬删；翻活/异常/超时未检一律豁免。
 * 带网络重试（api/qRetry）——dev 后端 nodemon 重启窗口与 WAN 抖动不容错会整脚本崩。
 * 用法：cd backend/apps/crossPlatformBackend && PURGE_TOKEN=... npx tsx ../../../.temp/tree-dead-purge/purge-import.mts
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

const TOKEN = process.env.PURGE_TOKEN!
const BASE = 'http://localhost:3279'
const CHUNK = 50
const POLL_INTERVAL_MS = 20000
const CHUNK_TIMEOUT_MS = 15 * 60 * 1000

const sleep = (ms: number) => new Promise((s) => setTimeout(s, ms))

async function api(method: string, path: string, body?: unknown) {
  let lastErr: Error | null = null
  for (let i = 0; i < 8; i++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'Blade-Auth': TOKEN },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(30000)
      })
      return (await res.json().catch(() => ({ success: false, msg: `HTTP ${res.status}` }))) as any
    } catch (e) {
      lastErr = e as Error
      await sleep(15000)
    }
  }
  throw lastErr ?? new Error('api 重试耗尽')
}

async function qRetry(conn: any, sql: string, params?: unknown[]) {
  let lastErr: Error | null = null
  for (let i = 0; i < 8; i++) {
    try {
      return await conn.query(sql, params)
    } catch (e) {
      lastErr = e as Error
      await sleep(15000)
    }
  }
  throw lastErr ?? new Error('query 重试耗尽')
}

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [rows] = await qRetry(conn, `SELECT id FROM share WHERE deletedAt IS NULL AND sourceType='import'
    AND linkStatus IN (0,3)
    AND NOT (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL) ORDER BY id`)
  const ids = (rows as any[]).map(r => String(r.id))
  console.log(`待复检导入死链 ${ids.length} 条`)
  if (!ids.length) { await conn.end(); return }

  let cursor = 0
  let purged = 0, spared = 0, chunks = 0
  while (cursor < ids.length) {
    const chunk = ids.slice(cursor, cursor + CHUNK)
    const chunkStart = new Date(Date.now() - 5000).toISOString().slice(0, 19).replace('T', ' ')
    chunks++

    let started = false
    for (let retry = 0; retry < 10 && !started; retry++) {
      const r = await api('POST', '/api/share/link-check', { ids: chunk, limit: CHUNK })
      if (r?.success && r?.data?.jobId) { started = true; break }
      console.log(`  link-check 冲突/失败（${r?.msg ?? '?'}），60s 后重试 ${retry + 1}/10`)
      await sleep(60000)
    }
    if (!started) { console.log(`  chunk@${cursor} 复检无法启动，跳过该 chunk（保守不删）`); cursor += CHUNK; continue }

    const deadline = Date.now() + CHUNK_TIMEOUT_MS
    let checked = 0
    while (Date.now() < deadline) {
      await sleep(POLL_INTERVAL_MS)
      const [p] = await qRetry(conn,
        `SELECT COUNT(*) n FROM share WHERE id IN (${chunk.map(() => '?').join(',')}) AND linkCheckedAt > ?`,
        [...chunk, chunkStart])
      checked = Number((p as any[])[0].n)
      if (checked >= chunk.length) break
    }
    console.log(`  chunk@${cursor} 复检完成 ${checked}/${chunk.length}`)

    const [deadRows] = await qRetry(conn,
      `SELECT id FROM share WHERE id IN (${chunk.map(() => '?').join(',')})
       AND linkStatus = 2 AND linkCheckedAt > ? AND deletedAt IS NULL`,
      [...chunk, chunkStart])
    const deadIds = (deadRows as any[]).map(r => String(r.id))
    spared += chunk.length - deadIds.length

    for (const id of deadIds) {
      const r = await api('DELETE', `/api/admin/share/remove/${id}`)
      if (!r?.success) console.log(`  软删失败 ${id.slice(0, 8)}: ${r?.msg}`)
    }
    for (let i = 0; i < deadIds.length; i += 100) {
      const r = await api('POST', '/api/admin/share/batch-hard-delete', { ids: deadIds.slice(i, i + 100) })
      if (r?.success) purged += r.data?.deleted ?? 0
      else console.log(`  批量硬删失败: ${r?.msg}`)
    }
    console.log(`  chunk@${cursor} 完成：确认死 ${deadIds.length} 已硬删 ${purged}（累计）`)
    cursor += CHUNK
  }

  const [after] = await qRetry(conn, `SELECT
    (SELECT COUNT(*) FROM share) total,
    (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND sourceType='import' AND linkStatus IN (0,3) AND NOT (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)) remaining`)
  console.log(`\n完成：chunks=${chunks} 硬删=${purged} 翻活/异常豁免=${spared}`)
  console.log('库核验:', JSON.stringify(after))
  await conn.end()
}

void main()
