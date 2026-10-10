/**
 * 失效链接硬删除 · 阶段 0：全量复探
 *
 * 目的：linkCheckReason 全库为空，linkStatus=2 是单次探测结论——删除前对全部失效行
 * 再跑一轮链接检测（复用 ShareLinkCheckService，写回逻辑与生产一致），只删「复探仍失效」。
 *
 * 集合快照：候选 id 在启动时固定；复探期间树加速器/生产新标死的行不在快照内，
 * 结束时只对快照内 id 判定，避免混入未复探过的新增失效行。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/recheck-invalid/recheck.mts
 * 产物：../../../.temp/recheck-invalid/recheck-result.json
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}][${((Date.now() - t0) / 60000).toFixed(0)}m] ${msg}`)

const BATCH = 100
const OUT = new URL('./recheck-result.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

const { shareLinkCheckService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareLinkCheckService/index.js')
const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default

const svc = shareLinkCheckService as any
const isRunning = () => svc.isRunning()

// 1. 候选集快照
const recheckStart = new Date()
const [rows] = await db.query(
  `SELECT id FROM share WHERE deletedAt IS NULL AND linkStatus = 2 ORDER BY linkCheckedAt ASC`
) as any[]
const ids: string[] = rows.map((r: any) => r.id)
log(`候选集快照：${ids.length} 条失效行（recheckStart=${recheckStart.toISOString()}）`)

// 2. 分批复探
let done = 0
let tally = { valid: 0, invalid: 0, error: 0, skipped: 0 }
for (let i = 0; i < ids.length; i += BATCH) {
  const batch = ids.slice(i, i + BATCH)
  // 锁被占（其他触发方）则等待让路
  let start = await svc.startJob({ ids: batch, limit: BATCH })
  if (start.reused || (!start.jobId && isRunning())) {
    log(`检测锁被占，等待 60s 重试（批 ${i / BATCH + 1}）`)
    await new Promise(r => setTimeout(r, 60_000))
    start = await svc.startJob({ ids: batch, limit: BATCH })
  }
  if (!start.jobId) { log(`批 ${i / BATCH + 1} 无目标，跳过`); continue }

  while (isRunning()) await new Promise(r => setTimeout(r, 3000))
  const s = svc.state ?? {}
  tally = {
    valid: tally.valid + Number(s.valid ?? 0),
    invalid: tally.invalid + Number(s.invalid ?? 0),
    error: tally.error + Number(s.error ?? 0),
    skipped: tally.skipped + Number(s.skipped ?? 0)
  }
  done += batch.length
  log(`进度 ${done}/${ids.length}（本批 valid=${s.valid} invalid=${s.invalid} error=${s.error}；累计 invalid=${tally.invalid}）`)
}

// 3. 复探后判定：快照内 id 且 linkCheckedAt > recheckStart（本轮真的被复探过）且仍为 2
const [after] = await db.query(
  `SELECT id FROM share
   WHERE id IN (${ids.map(() => '?').join(',')})
     AND linkStatus = 2 AND linkCheckedAt > ? AND deletedAt IS NULL`,
  [ids, recheckStart]
) as any[]
const stillInvalid: string[] = after.map((r: any) => r.id)
const revived = ids.length - stillInvalid.length - (ids.length - done) // 粗略：复活 = 快照 - 仍失效 - 未探到

writeFileSync(OUT, JSON.stringify({
  recheckStart: recheckStart.toISOString(),
  finishedAt: new Date().toISOString(),
  snapshotCount: ids.length,
  stillInvalid,
  tally
}, null, 2))
log(`完成：快照 ${ids.length}，复探仍失效 ${stillInvalid.length} 条，结果已写 ${OUT}`)
log(`明细 tally=${JSON.stringify(tally)}`)
process.exit(0)
