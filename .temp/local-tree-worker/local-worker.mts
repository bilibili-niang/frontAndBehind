/**
 * 本地辅助补树 worker（2026-09-29 用户指令「本地也一起来跑，辅助一下」）
 *
 * 背景：treeRefresh 死队列修复（fa37308a）后生产容器每 2 小时一批 ≤500 条，
 * 1.71 万存量约需 3 天。本 worker 在本地机器并行跑批加速。
 *
 * 与生产容器的互斥（关键设计，SequentialItemJob 的锁是进程内存锁跨进程不互斥）：
 *   - 生产 scheduler.executeJob 有 DB 级重入防护：cron_job.status='running' 时跳过触发
 *     并落 skip 日志（scheduler.ts「并发重入防护」段）
 *   - worker 开跑前置 status='running'、跑完置回 'idle' + lastRunAt——生产到点触发
 *     时看到 running 自动让路；worker 开工前也检查 status，生产在跑则等待
 *   - 僵死接管：status=running 但 app_log 30 分钟无 [ShareFileTree] 逐条日志且
 *     lastRunAt 早于 3 小时前 → 视为僵死，重置 idle 接管（模仿 resetRunning 语义）
 *
 * 批次完成检测（零后端改动）：ShareFileTreeService.runJob 末尾会打
 * 「[ShareFileTree] 任务完成 jobId=<id> 共 N 条（更新 X / 无树 Y / 失败 Z）」并双写
 * app_log——worker 以 startJob 返回的 jobId 轮询该日志判定本批完成。
 *
 * 安全阀：
 *   - 常驻模式（0929）：队列空/批次捞空不再退出，休眠 --poll-minutes（缺省 10 分钟）后
 *     重查——新爬取资源持续入队，本地常驻补生产 2 小时档位之间的空档
 *   - 批次优先级与生产同构（0929「数据量很多，本地多线程去跑」）：noTree 优先，
 *     捞空后进入 stale 旧树重探（--stale-days 缺省 10，与生产 cron 默认一致）
 *   - --max-batches N 限制总批数（缺省无限）；90 分钟批次超时仍退出防僵死锁
 *   - SIGINT/SIGTERM → finally 置回 idle，不留僵死 running 挡生产
 *
 * 跑法（cwd 必须在 app 目录）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/local-tree-worker/local-worker.mts [--max-batches N] [--concurrency N]
 *   --concurrency 缺省 4（1~8 夹紧）：依赖服务端 runJob 并发工作池（0929），生产 cron 不传保持串行
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(dir, '../../backend/apps/crossPlatformBackend')
const req = createRequire(path.resolve(appDir, 'package.json'))
req('dotenv').config({ path: path.resolve(appDir, '.env.development') })
process.chdir(appDir)

const { pathToFileURL } = await import('node:url')
const { default: db } = await import(pathToFileURL(path.resolve(appDir, 'src/config/db.ts')).href)
const { default: ShareRepository } = await import(pathToFileURL(path.resolve(appDir, 'src/repository/ShareRepository.ts')).href)
const { shareFileTreeService } = await import(pathToFileURL(path.resolve(appDir, 'src/service/Share/ShareFileTreeService/index.ts')).href)
const mysql = req('mysql2/promise')

const args = process.argv.slice(2)
const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? Number(args[i + 1]) : undefined }
const MAX_BATCHES = argOf('--max-batches') ?? 0
/** 并发道数（0929 服务端 runJob 支持工作池后新增；4 起步观察风控，异常率升高降回 1） */
const CONCURRENCY = Math.min(8, Math.max(1, argOf('--concurrency') ?? 4))
/** 常驻轮询间隔（0929 用户指令「本地也继续跑」：队列空不再退出，休眠等新爬取入队） */
const IDLE_POLL_MS = Math.max(1, argOf('--poll-minutes') ?? 10) * 60_000
/** 旧树重探阈值（0929 用户指令「数据量很多，本地多线程去跑」：noTree 清零后与生产同构进入 stale） */
const STALE_DAYS = Math.min(90, Math.max(1, argOf('--stale-days') ?? 10))
const TREE_JOB_ID = 'aa3a82c307b04c56bb71d6ec2d4612e5' // 生产 treeRefresh 启用行

const DB_OPTS = {
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME, connectTimeout: 10_000,
}
let rawConn = await mysql.createConnection(DB_OPTS)
const reconnect = async () => {
  try { await rawConn.end() } catch {}
  rawConn = await mysql.createConnection(DB_OPTS)
}
/** 查询自愈（0930）：退避睡眠期间连接被对端重置（NAT/服务器空闲超时，实测 ECONNRESET），
 * mysql2 不自动重连——此处重建连接重试一次，仍失败由主循环兜底退避 */
const q = async (sql: string, params?: any[]) => {
  try {
    return (await rawConn.query(sql, params))[0] as any[]
  } catch (err: any) {
    console.log(`[${ts()}] DB 连接异常（${err?.code || err?.message || err}），重建连接重试`)
    await reconnect()
    return (await rawConn.query(sql, params))[0] as any[]
  }
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

/** 生产 treeRefresh 行状态 */
const getProdStatus = async (): Promise<{ status: string; lastRunAt: string | null }> => {
  const rows = await q(`SELECT status, lastRunAt FROM cron_job WHERE id = ?`, [TREE_JOB_ID])
  return rows[0] ?? { status: 'unknown', lastRunAt: null }
}
const setProdStatus = async (status: 'running' | 'idle') => {
  await q(`UPDATE cron_job SET status = ?, lastRunAt = NOW() WHERE id = ?`, [status, TREE_JOB_ID])
}
/** 纯 NULL 无树余量 */
const pureNullCount = async (): Promise<number> => {
  const rows = await q(
    `SELECT COUNT(*) AS n FROM share
     WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NULL`
  )
  return rows[0].n
}
/** app_log 最近 N 分钟有无 ShareFileTree 逐条活动 */
const recentActivity = async (minutes: number): Promise<boolean> => {
  const rows = await q(
    `SELECT COUNT(*) AS n FROM app_log
     WHERE message LIKE '%ShareFileTree] [%'
       AND createdAt >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`, [minutes]
  )
  return rows[0].n > 0
}
/** 本批完成判定：app_log 出现该 jobId 的任务完成日志 */
const waitBatchFinished = async (jobId: string, timeoutMin: number): Promise<string | null> => {
  const deadline = Date.now() + timeoutMin * 60_000
  while (Date.now() < deadline) {
    await sleep(30_000)
    const rows = await q(
      `SELECT message FROM app_log
       WHERE message LIKE ? ORDER BY id DESC LIMIT 1`,
      [`%[ShareFileTree] 任务完成 jobId=${jobId}%`]
    )
    if (rows[0]) return String(rows[0].message)
  }
  return null
}

let released = false
const release = async () => {
  if (released) return
  released = true
  await setProdStatus('idle').catch(() => {})
  console.log(`[${ts()}] 状态已释放（cron_job.status → idle）`)
}
process.on('SIGINT', async () => { console.log('\n收到中断，收尾中…'); await release(); process.exit(0) })
process.on('SIGTERM', async () => { await release(); process.exit(0) })

console.log(`[${ts()}] 本地辅助补树 worker 启动（max-batches=${MAX_BATCHES || '无限'} concurrency=${CONCURRENCY}）`)

let batches = 0
outer: while (true) {
 try {
  // 1. 生产在跑则等待（status=running 且最近有活动）
  const prod = await getProdStatus()
  if (prod.status === 'running') {
    const active = await recentActivity(30)
    const stale = prod.lastRunAt && Date.now() - new Date(prod.lastRunAt).getTime() > 3 * 3600_000
    if (!active && stale) {
      console.log(`[${ts()}] 检测到僵死 running（lastRunAt=${prod.lastRunAt} 且 30 分钟无日志），重置接管`)
      await setProdStatus('idle')
    } else {
      console.log(`[${ts()}] 生产批次进行中（status=running${active ? '' : '，等心跳'}），60s 后重查`)
      await sleep(60_000)
      continue
    }
  }

  // 2. 占位（防生产到点撞车；executeJob 的重入防护会让生产自动跳过）
  await setProdStatus('running')

  // 3. 触发一批（严格优先级与生产 treeRefresh 同构：noTree 优先，捞空后 stale 旧树重探）
  const remaining = await pureNullCount()
  let start = { jobId: '', total: 0, reused: false }
  let scope = ''
  if (remaining > 0) {
    scope = 'noTree'
    start = await shareFileTreeService.startJob({ scope: 'noTree', concurrency: CONCURRENCY })
  }
  if (!start.jobId) {
    scope = 'stale'
    const before = new Date(Date.now() - STALE_DAYS * 24 * 3600_000).toISOString().slice(0, 10)
    start = await shareFileTreeService.startJob({ scope: 'stale', before, concurrency: CONCURRENCY })
  }
  if (!start.jobId) {
    console.log(`[${ts()}] noTree 捞空且 stale（>${STALE_DAYS}天）无可重探条目，${IDLE_POLL_MS / 60_000} 分钟后重查`)
    await setProdStatus('idle')
    await sleep(IDLE_POLL_MS)
    continue
  }
  batches++
  console.log(`[${ts()}] 本地批次 #${batches} 启动 scope=${scope} jobId=${start.jobId} 共 ${start.total} 条（noTree 余量 ${remaining}）`)

  // 4. 等本批完成（app_log 完成日志）
  const doneMsg = await waitBatchFinished(start.jobId, 90)
  if (!doneMsg) {
    console.log(`[${ts()}] ⚠ 批次 90 分钟未观测到完成日志（jobId=${start.jobId}），置 idle 退出防僵死锁`)
    await setProdStatus('idle')
    break
  }
  const nowNull = await pureNullCount()
  console.log(`[${ts()}] 批次完成：${doneMsg.slice(doneMsg.indexOf('共'))} | 纯 NULL 余量 → ${nowNull}`)
  released = false
  await setProdStatus('idle')
  if (MAX_BATCHES && batches >= MAX_BATCHES) {
    console.log(`[${ts()}] 已达 --max-batches=${MAX_BATCHES}，收工`)
    break
  }
  if (start.total <= 10) {
    // 尾批退避：ERROR 不写哨兵的顽固行（429 窗口/预算耗尽）会反复出现在队头，
    // 微批次 + 15s 间隔会紧循环刷日志；按轮询间隔退避，顺带给频控窗口冷却时间
    console.log(`[${ts()}] 尾批重试（${start.total} 条），退避 ${IDLE_POLL_MS / 60_000} 分钟防紧循环`)
    await sleep(IDLE_POLL_MS)
  } else {
    await sleep(15_000)
  }
 } catch (err: any) {
  // 守护进程兜底（0930）：任何未预期异常（DB 抖动等）不崩进程——退避重查。
  // 此时最多丢一批的收尾观测，服务端任务本身在 app 侧继续跑完写库
  console.log(`[${ts()}] ⚠ 本轮异常（${err?.code || err?.message || err}），${IDLE_POLL_MS / 60_000} 分钟后重查`)
  await setProdStatus('idle').catch(() => {})
  await sleep(IDLE_POLL_MS)
  continue
 }
}
await release()
await rawConn.end()
await (db as any).sequelize?.close?.().catch?.(() => {})
console.log(`[${ts()}] worker 退出（本session共 ${batches} 批）`)
process.exit(0)
