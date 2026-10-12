/**
 * 本地建树马拉松（2026-10-13 夜间，用户指令「本地也加速构建，一直到早上九点」）
 * 移植自 .temp/local-tree-worker/local-worker.mts（tsx 跑不了 ORM 装饰器，改 ts-node --transpile-only）
 * 差异：新增 --deadline "YYYY-MM-DD HH:mm" 到点不再开新批、释放状态位后退出
 */
import { createRequire } from 'module'
import path from 'path'

const appDir = path.resolve(__dirname)
const req = createRequire(path.join(appDir, 'package.json'))
req('dotenv').config({ path: path.join(appDir, '.env.development') })
req('module-alias').addAliases({ '@': path.join(appDir, 'src') })
process.chdir(appDir)

async function main() {
  const { default: db } = await import('@/config/db')
  await db.addModels(Object.values(db.models))
  const { shareFileTreeService } = await import('@/service/Share/ShareFileTreeService/index')
  await db.authenticate()
  const mysql = req('mysql2/promise')

  const args = process.argv.slice(2)
  const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : undefined }
  const CONCURRENCY = Math.min(8, Math.max(1, Number(argOf('--concurrency') ?? 6)))
  const IDLE_POLL_MS = Math.max(1, Number(argOf('--poll-minutes') ?? 5)) * 60_000
  const STALE_DAYS = 10
  const DEADLINE = argOf('--deadline') ? new Date(String(argOf('--deadline'))).getTime() : 0
  const TREE_JOB_ID = 'aa3a82c307b04c56bb71d6ec2d4612e5'

  const DB_OPTS = {
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME, connectTimeout: 10_000,
  }
  let rawConn = await mysql.createConnection(DB_OPTS)
  const reconnect = async () => { try { await rawConn.end() } catch {} rawConn = await mysql.createConnection(DB_OPTS) }
  const q = async (sql: string, params?: any[]) => {
    try { return (await rawConn.query(sql, params))[0] as any[] }
    catch (err: any) {
      console.log(`[${ts()}] DB 连接异常（${err?.code || err?.message || err}），重建连接重试`)
      await reconnect()
      return (await rawConn.query(sql, params))[0] as any[]
    }
  }
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
  const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

  const getProdStatus = async () => (await q(`SELECT status, lastRunAt FROM cron_job WHERE id = ?`, [TREE_JOB_ID]))[0] ?? { status: 'unknown', lastRunAt: null }
  const setProdStatus = async (status: 'running' | 'idle') => { await q(`UPDATE cron_job SET status = ?, lastRunAt = NOW() WHERE id = ?`, [status, TREE_JOB_ID]) }
  const pureNullCount = async () => (await q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NULL`))[0].n
  const recentActivity = async (minutes: number) => ((await q(
    `SELECT COUNT(*) AS n FROM app_log WHERE message LIKE '%ShareFileTree] [%' AND createdAt >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`, [minutes]))[0].n > 0)
  const waitBatchFinished = async (jobId: string, timeoutMin: number): Promise<string | null> => {
    const deadline = Date.now() + timeoutMin * 60_000
    while (Date.now() < deadline) {
      await sleep(30_000)
      const rows = await q(`SELECT message FROM app_log WHERE message LIKE ? ORDER BY id DESC LIMIT 1`, [`%[ShareFileTree] 任务完成 jobId=${jobId}%`])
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
  process.on('SIGINT', async () => { await release(); process.exit(0) })
  process.on('SIGTERM', async () => { await release(); process.exit(0) })

  console.log(`[${ts()}] 建树马拉松启动 concurrency=${CONCURRENCY} deadline=${DEADLINE ? new Date(DEADLINE).toLocaleString('zh-CN') : '无'}`)

  let batches = 0
  outer: while (true) {
    try {
      if (DEADLINE && Date.now() >= DEADLINE - 60_000) {
        console.log(`[${ts()}] 已到 deadline 前最后窗口，收工`)
        break
      }
      const prod = await getProdStatus()
      if (prod.status === 'running') {
        const active = await recentActivity(30)
        const stale = prod.lastRunAt && Date.now() - new Date(prod.lastRunAt).getTime() > 3 * 3600_000
        if (!active && stale) {
          console.log(`[${ts()}] 检测到僵死 running（lastRunAt=${prod.lastRunAt}），重置接管`)
          await setProdStatus('idle')
        } else {
          console.log(`[${ts()}] 生产批次进行中，60s 后重查`)
          await sleep(60_000)
          continue
        }
      }

      await setProdStatus('running')

      const remaining = await pureNullCount()
      let start: any = { jobId: '', total: 0 }
      let scope = ''
      // 顽固残行（页面缺 shareid/uk 的 BAIDU 等永远 null）会堵住 stale 大队列：
      // 余量大于阈值才走 noTree，否则让生产 treeRefresh 兜底、本地专注 stale 重探
      if (remaining > 20) {
        scope = 'noTree'
        start = await shareFileTreeService.startJob({ scope: 'noTree', concurrency: CONCURRENCY })
      }
      if (!start.jobId) {
        scope = 'stale'
        const before = new Date(Date.now() - STALE_DAYS * 24 * 3600_000).toISOString().slice(0, 10)
        start = await shareFileTreeService.startJob({ scope: 'stale', before, concurrency: CONCURRENCY })
      }
      if (!start.jobId) {
        console.log(`[${ts()}] noTree 捞空且 stale 无可重探条目，${IDLE_POLL_MS / 60_000} 分钟后重查`)
        await setProdStatus('idle')
        await sleep(IDLE_POLL_MS)
        continue
      }
      batches++
      console.log(`[${ts()}] 批次 #${batches} scope=${scope} jobId=${start.jobId} 共 ${start.total} 条（noTree 余量 ${remaining}）`)

      const doneMsg = await waitBatchFinished(start.jobId, 90)
      if (!doneMsg) {
        console.log(`[${ts()}] ⚠ 批次 90 分钟未完成（jobId=${start.jobId}），置 idle 退出防僵死锁`)
        await setProdStatus('idle')
        break
      }
      const nowNull = await pureNullCount()
      console.log(`[${ts()}] 批次完成：${doneMsg.slice(doneMsg.indexOf('共'))} | 纯 NULL 余量 → ${nowNull}`)
      released = false
      await setProdStatus('idle')
      if (start.total <= 10) {
        console.log(`[${ts()}] 尾批重试（${start.total} 条），退避 ${IDLE_POLL_MS / 60_000} 分钟`)
        await sleep(IDLE_POLL_MS)
      } else {
        await sleep(15_000)
      }
    } catch (err: any) {
      console.log(`[${ts()}] ⚠ 本轮异常（${err?.code || err?.message || err}），${IDLE_POLL_MS / 60_000} 分钟后重查`)
      await setProdStatus('idle').catch(() => {})
      await sleep(IDLE_POLL_MS)
      continue
    }
  }
  await release()
  await rawConn.end()
  await (db as any).close?.().catch?.(() => {})
  console.log(`[${ts()}] 马拉松退出（共 ${batches} 批）`)
  process.exit(0)
}

main().catch(e => { console.error('fatal:', e?.message || e); process.exit(1) })
