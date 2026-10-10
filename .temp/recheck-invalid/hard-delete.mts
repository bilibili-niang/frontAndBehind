/**
 * 失效链接清理 · 阶段 4：硬删除（物理清除，不可恢复）
 *
 * 前置：2026-10-10 软删 13502 条 + 历史遗留软删 ~107 条，观察期经用户确认提前结束，
 *       明确授权执行（用户原话「硬删除吧」）。
 * 动作：shareService.adminBatchHardDelete 分批（500/批）——仅软删行生效（活行天然跳过），
 *       单条连带清理条目边/孤儿条目/标签边/影片边（purgeShareRelations）。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/recheck-invalid/hard-delete.mts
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
const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)

const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default
const shareServiceMod = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.js')
const shareService = (shareServiceMod as any).shareService ?? (shareServiceMod as any).default

let totalDeleted = 0
let totalOrphanItems = 0
let round = 0
while (true) {
  const [rows] = await db.query(
    `SELECT id FROM share WHERE deletedAt IS NOT NULL ORDER BY deletedAt ASC LIMIT ${BATCH}`
  ) as any[]
  if (rows.length === 0) break
  const ids = rows.map((r: any) => r.id)
  const res = await shareService.adminBatchHardDelete(ids)
  totalDeleted += res.deleted
  totalOrphanItems += res.orphanItems ?? 0
  round++
  log(`第 ${round} 批：硬删 ${res.deleted}（孤儿条目累计 ${totalOrphanItems}；累计硬删 ${totalDeleted}）`)
}

log(`✓ 硬删除完成：共物理清除 ${totalDeleted} 条，连带清理孤儿条目 ${totalOrphanItems} 条，用时 ${((Date.now() - t0) / 60000).toFixed(1)} 分钟`)

const [check] = await db.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NOT NULL`) as any[]
log(`终态核验：回收站剩余 ${check[0].c} 条（应为 0）`)
process.exit(0)
