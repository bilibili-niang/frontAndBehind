/**
 * 无树死链资源复检 + 硬删除（2026-10-04）
 *
 * 依据：.temp/db-audit / work 页无树资源排查——无树死链 5839 条（夸克 4139/阿里 1022/百度 615/磁力 63）
 * 不可恢复且无展示价值，用户拍板硬删除，但删除前必须逐条复检链接（防误删临时失效/网络抖动误判）。
 *
 * 流程（50 条一 chunk 循环）：
 *   ① POST /api/share/link-check {ids} 复检（现成异步任务，串行限频防风控）
 *   ② 轮询 DB 等本 chunk 全部出现新 linkCheckedAt（15 分钟超时保护）
 *   ③ 复检后仍 linkStatus=2 的 → 软删（DELETE /admin/share/remove/:id）→ 批量硬删（≤100/次，仅软删行生效）
 *      复检翻活/检测异常/超时未检的一律豁免跳过
 *
 * 前置备份：mysqldump 目标行 → .temp/tree-dead-purge/backup/（回滚重放即可）
 * 用法：cd backend/apps/crossPlatformBackend && PURGE_TOKEN=... npx tsx ../../../.temp/tree-dead-purge/purge.mts
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

const TOKEN = process.env.PURGE_TOKEN!
const BASE = 'http://localhost:3279'
const CHUNK = 50
const POLL_INTERVAL_MS = 20000
const CHUNK_TIMEOUT_MS = 15 * 60 * 1000

const sleep = (ms: number) => new Promise(s => setTimeout(s, ms))

/** 带网络重试的 API 调用（dev 后端 nodemon 重启窗口会 ECONNREFUSED，不容错会整脚本崩） */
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

/** 带网络重试的 DB 查询（跨网 WAN 抖动容错） */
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
  const [rows] = await qRetry(conn, `SELECT id FROM share WHERE deletedAt IS NULL AND linkStatus = 2
    AND NOT (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL) ORDER BY id`)
  const ids = (rows as any[]).map(r => String(r.id))
  console.log(`待复检死链 ${ids.length} 条`)
  if (!ids.length) { await conn.end(); return }

  let cursor = 0
  let purged = 0, sparedAlive = 0, sparedTimeout = 0, chunks = 0
  while (cursor < ids.length) {
    const chunk = ids.slice(cursor, cursor + CHUNK)
    const chunkStart = new Date(Date.now() - 5000).toISOString().slice(0, 19).replace('T', ' ')
    chunks++

    // ① 触发复检（任务互斥时等待重试；limit 显式拉满 50 对齐 chunk，默认只有 20）
    let started = false
    for (let retry = 0; retry < 10 && !started; retry++) {
      const r = await api('POST', '/api/share/link-check', { ids: chunk, limit: CHUNK })
      if (r?.success && r?.data?.jobId) { started = true; break }
      console.log(`  link-check 冲突/失败（${r?.msg ?? '?'}），60s 后重试 ${retry + 1}/10`)
      await sleep(60000)
    }
    if (!started) { console.log(`  chunk@${cursor} 复检无法启动，跳过该 chunk（保守不删）`); cursor += CHUNK; continue }

    // ② 轮询等复检完成（chunk 全部出现新 linkCheckedAt）
    const deadline = Date.now() + CHUNK_TIMEOUT_MS
    let checked = 0
    while (Date.now() < deadline) {
      await new Promise(s => setTimeout(s, POLL_INTERVAL_MS))
      const [p] = await qRetry(conn,
        `SELECT COUNT(*) n FROM share WHERE id IN (${chunk.map(() => '?').join(',')}) AND linkCheckedAt > ?`,
        [...chunk, chunkStart])
      checked = Number((p as any[])[0].n)
      if (checked >= chunk.length) break
    }
    console.log(`  chunk@${cursor} 复检完成 ${checked}/${chunk.length}`)

    // ③ 收集复检后仍死的（新鲜检查时间戳判定；翻活/异常/未检的豁免）
    const [deadRows] = await qRetry(conn,
      `SELECT id FROM share WHERE id IN (${chunk.map(() => '?').join(',')})
       AND linkStatus = 2 AND linkCheckedAt > ? AND deletedAt IS NULL`,
      [...chunk, chunkStart])
    const deadIds = (deadRows as any[]).map(r => String(r.id))
    sparedAlive += chunk.length - deadIds.length - (chunk.length - checked > 0 ? chunk.length - checked : 0)
    sparedTimeout += chunk.length - checked

    // ④ 软删 + 批量硬删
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
    (SELECT COUNT(*) FROM share_item_map m LEFT JOIN share_item s ON s.id=m.itemId WHERE s.id IS NULL) danglingEdges`)
  console.log(`\n完成：chunks=${chunks} 硬删=${purged} 翻活豁免≈${sparedAlive} 超时豁免=${sparedTimeout}`)
  console.log('库核验:', JSON.stringify(after))
  await conn.end()
}

void main()
