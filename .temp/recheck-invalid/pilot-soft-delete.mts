/**
 * 失效链接清理 · 阶段 1：试点软删（本轮复探确认仍失效的前 100 条）
 *
 * 集合口径：linkStatus=2 AND linkCheckedAt >= 复探开始时刻（14:56:20）AND deletedAt IS NULL
 * —— recheck.mts 批次本体已全部跑完（7098/7098），收尾判定 SQL 报错不影响数据：
 *    linkCheck 写回的 linkCheckedAt 即「本轮复探确认」标记（树探测批写 probedAt 不写此列）。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/recheck-invalid/pilot-soft-delete.mts [数量，默认100]
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const PILOT = Number(process.argv[2]) || 100
const RECHECK_START = '2026-10-10 14:56:20'

const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default
const shareServiceMod = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.js')
const shareService = (shareServiceMod as any).shareService ?? (shareServiceMod as any).default

const [rows] = await db.query(
  `SELECT id FROM share
   WHERE linkStatus = 2 AND linkCheckedAt >= '${RECHECK_START}' AND deletedAt IS NULL
   ORDER BY linkCheckedAt ASC LIMIT ${PILOT}`
) as any[]
const ids: string[] = rows.map((r: any) => r.id)
console.log(`试点集：${ids.length} 条（本轮复探确认仍失效集合的前 ${PILOT} 条）`)
if (ids.length === 0) { console.log('无待删条目'); process.exit(0) }

// 软删前状态留痕
const [before] = await db.query(
  `SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND id IN (${ids.map((i) => `'${i}'`).join(',')})`
) as any[]
console.log(`软删前快照内存活行：${before[0].c}`)

const res = await shareService.adminBatchRemove(ids)
console.log(`✓ 软删完成：删除 ${res.deleted}，跳过 ${res.skipped}`)

// 抽验：deletedAt 已置位 + C 端公开口径不可见（status/公开 where 由服务口径兜底）
const [after] = await db.query(
  `SELECT SUM(deletedAt IS NOT NULL) deleted, SUM(deletedAt IS NULL) alive
   FROM share WHERE id IN (${ids.map((i) => `'${i}'`).join(',')})`
) as any[]
console.log(`抽验：已软删 ${after[0].deleted} / 仍存活 ${after[0].alive}`)

// 展示 5 条样例（标题供人工复核）
const [sample] = await db.query(
  `SELECT platform, LEFT(title, 30) AS title, deletedAt FROM share
   WHERE id IN (${ids.slice(0, 5).map((i) => `'${i}'`).join(',')})`
) as any[]
console.log('样例（前 5 条）:')
for (const r of sample) console.log(`   ${r.platform}  ${r.title}  deletedAt=${r.deletedAt ? '已置位' : '未删'}`)

console.log('\n✓ 试点软删完成——请到管理后台「已删除」筛选与 C 端各确认一眼，无误后回复继续全量软删')
process.exit(0)
