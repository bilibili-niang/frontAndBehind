/**
 * 失效链接清理 · 阶段 2：全量软删
 *
 * 集合：linkStatus=2 AND linkCheckedAt >= 复探开始(14:56:20) AND deletedAt IS NULL
 *       （= 复探确认 7098 + 复探期间树探测新判死 ~5900，均为网盘 API 明确判死）
 * 动作：shareService.adminBatchRemove 分批（500/批）paranoid 软删，可恢复。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/recheck-invalid/bulk-soft-delete.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const BATCH = 500
const RECHECK_START = '2026-10-10 14:56:20'
const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)

const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default
const shareServiceMod = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.js')
const shareService = (shareServiceMod as any).shareService ?? (shareServiceMod as any).default

let totalDeleted = 0
let totalSkipped = 0
let round = 0
while (true) {
  const [rows] = await db.query(
    `SELECT id FROM share
     WHERE linkStatus = 2 AND linkCheckedAt >= '${RECHECK_START}' AND deletedAt IS NULL
     ORDER BY linkCheckedAt ASC LIMIT ${BATCH}`
  ) as any[]
  if (rows.length === 0) break
  const ids = rows.map((r: any) => r.id)
  const res = await shareService.adminBatchRemove(ids)
  totalDeleted += res.deleted
  totalSkipped += res.skipped
  round++
  log(`第 ${round} 批：删除 ${res.deleted}，跳过 ${res.skipped}（累计删除 ${totalDeleted}）`)
}

log(`✓ 全量软删完成：共删除 ${totalDeleted} 条，跳过 ${totalSkipped} 条，用时 ${((Date.now() - t0) / 60000).toFixed(1)} 分钟`)

// 终态核验
const [check] = await db.query(
  `SELECT COUNT(*) c FROM share
   WHERE linkStatus = 2 AND linkCheckedAt >= '${RECHECK_START}' AND deletedAt IS NULL`
) as any[]
log(`终态核验：集合内仍存活 ${check[0].c} 条（应为 0）`)
process.exit(0)
