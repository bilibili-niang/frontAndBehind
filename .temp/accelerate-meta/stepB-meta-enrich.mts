/**
 * metaEnrich 本地加速 · Step B：全量循环（1000 条/批，直到队列清空）
 *
 * 代理注入同 Step A（NODE_USE_ENV_PROXY + https.globalAgent）。
 * 与生产 30min/批 并行消化，互不冲突（队列取条目天然错开+幂等写回）。
 *
 * 用法：见 stepA 头注释的 env 前缀
 *   npx tsx ../../../.temp/accelerate-meta/stepB-meta-enrich.mts [最大批数，默认不限]
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const https = requireFromApp('https')
const { HttpsProxyAgent } = requireFromApp('https-proxy-agent')
https.globalAgent = new HttpsProxyAgent(process.env.HTTPS_PROXY || 'http://127.0.0.1:7897')

const maxRounds = Number(process.argv[2]) || Infinity
const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}][${((Date.now() - t0) / 60000).toFixed(0)}m] ${msg}`)

const { metaEnrichService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaEnrichService/index.js')
const svc = metaEnrichService as any
const isRunning = () => svc.isRunning()

let round = 0
while (round < maxRounds) {
  const queue = await metaEnrichService.countQueue()
  if (queue === 0) { log('✓ 刮削队列已清空'); break }
  round++
  const start = await svc.startJob({ limit: 1000 })
  if (!start.jobId) { log('无可处理条目（可能均进行中），60s 后重试'); await new Promise(r => setTimeout(r, 60_000)); continue }
  log(`第 ${round} 批启动：${start.total} 条（队列 ${queue}）`)
  // 批次看门狗：providers 的 fetch 无超时，偶发外网挂起会卡死整批——
  // 45 分钟（名义批时长 20-33 分钟）仍 isRunning 则退出进程，交给外层 wrapper 重启
  const batchStart = Date.now()
  const WATCHDOG_MS = 45 * 60 * 1000
  while (isRunning()) {
    if (Date.now() - batchStart > WATCHDOG_MS) {
      log(`⚠ 第 ${round} 批超过 ${WATCHDOG_MS / 60000} 分钟未完成（疑似请求挂起），退出交由外层重启`)
      process.exit(3)
    }
    await new Promise(r => setTimeout(r, 5000))
  }
  const s = svc.state ?? {}
  log(`第 ${round} 批完成：enriched=${s.enrichedCount ?? s.enriched} notFound=${s.notFoundCount ?? s.notFound} failed=${s.failedCount ?? s.failed}`)
}
log(`加速器退出，共 ${round} 批`)
process.exit(0)
