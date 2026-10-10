/**
 * 加速 demo · Step 3：treeRefresh 本地加速器（循环批次，长期跑）
 *
 * 原理：与生产调度器错峰——生产每 2h 一批 1000 条（批内 ~15-25 分钟 + 歇 ~95 分钟），
 * 本脚本在歇窗期连续跑批（每批 1000 条，服务内自持 400-800ms 条间防风控节奏），
 * 批前查 cron_log 若生产批次正在跑则避让 5 分钟，避免两进程重复处理同一批条目。
 *
 * 实测基线（Step 2，2026-10-10 14:06 本地）：~25 条/分钟，失效链跳过 ~0.7s/条，
 * 建树 ~2-5s/条；本地到网盘 API（夸克/阿里/百度）直连可用。
 * 已知限制：本地到 api.themoviedb.org 不通 → metaEnrich 不在本脚本范围（留给生产）。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/accelerate-demo/step3-accelerate.mts            # 跑到队列清空
 *   npx tsx ../../../.temp/accelerate-demo/step3-accelerate.mts 5          # 最多 5 批
 *   Ctrl+C 随时停止（当前条目处理完后批次中断，无副作用——已处理条目已落库）
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}][${((Date.now() - t0) / 60000).toFixed(0)}m] ${msg}`)

const maxRounds = Number(process.argv[2]) || Infinity
const AVOID_WINDOW_MIN = 25   // 生产批从触发到完成的典型时长上限（2h 调度 + 批内 ~25min）
const AVOID_SLEEP_MS = 5 * 60 * 1000
const BETWEEN_BATCH_MS = 60 * 1000

const { shareFileTreeService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareFileTreeService/index.js')
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default

const shareRepo = new ShareRepository()
const svc = shareFileTreeService as any
const isRunning = () => svc.isRunning()

/** 生产避让：cron_log 近 25 分钟内是否有未闭合的 treeRefresh running 记录 */
const producerRunning = async (): Promise<boolean> => {
  const [rows] = await db.query(
    `SELECT l.id FROM cron_log l
     WHERE l.jobType = 'treeRefresh' AND l.status = 'running'
       AND l.createdAt > DATE_SUB(NOW(), INTERVAL ${AVOID_WINDOW_MIN} MINUTE)
       AND NOT EXISTS (
         SELECT 1 FROM cron_log n
         WHERE n.jobType = 'treeRefresh' AND n.status IN ('success','failed','canceled')
           AND n.createdAt >= l.createdAt)
     LIMIT 1`
  ) as any[]
  return rows.length > 0
}

let round = 0
let totalUpdated = 0
while (round < maxRounds) {
  const queue = await shareRepo.countNoTreeRows()
  if (queue === 0) {
    log('✓ 无树队列已清空，加速器退出')
    break
  }

  if (await producerRunning()) {
    log(`生产批次进行中，避让 ${AVOID_SLEEP_MS / 60000} 分钟…`)
    await new Promise(r => setTimeout(r, AVOID_SLEEP_MS))
    continue
  }

  round++
  const before = queue
  const start = await svc.startJob({ scope: 'noTree' })
  if (!start.jobId) {
    log('无可处理条目（可能均为进行中），60s 后重试')
    await new Promise(r => setTimeout(r, BETWEEN_BATCH_MS))
    continue
  }
  log(`第 ${round} 批启动：本批 ${start.total} 条（队列 ${before}）`)

  while (isRunning()) await new Promise(r => setTimeout(r, 5000))
  const updated = Number(svc.state?.updated ?? 0)
  totalUpdated += updated
  const after = await shareRepo.countNoTreeRows()
  log(`第 ${round} 批完成：队列 ${before} → ${after}（消化 ${before - after}，建树 ${updated}）`)

  await new Promise(r => setTimeout(r, BETWEEN_BATCH_MS))
}

log(`加速器结束：共 ${round} 批，累计建树 ${totalUpdated} 条`)
process.exit(0)
