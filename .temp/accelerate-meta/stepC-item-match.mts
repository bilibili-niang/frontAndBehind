/**
 * itemAutoMatch 本地加速：循环 runBatch（500/批、并发 6，直到 pending 清空）
 *
 * 与生产每 30min/批500 并行消化。代理注入同 stepA（fetch 走 NODE_USE_ENV_PROXY，
 * https 走 globalAgent 替换）。
 *
 * 用法：见 stepA 头注释的 env 前缀
 *   npx tsx ../../../.temp/accelerate-meta/stepC-item-match.mts [最大批数，默认不限]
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

const mod = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/index.js')
const itemAutoMatchService = (mod as any).itemAutoMatchService ?? (mod as any).default
if (!itemAutoMatchService) { console.error('itemAutoMatchService 未找到，检查导出名'); process.exit(1) }

const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default
const pendingCount = async () => {
  const [rows] = await db.query(`SELECT COUNT(*) c FROM share_item WHERE status = 0`) as any[]
  return rows[0].c
}

let round = 0
while (round < maxRounds) {
  const pending = await pendingCount()
  if (pending === 0) { log('✓ 条目匹配队列已清空'); break }
  round++
  log(`第 ${round} 批启动（pending ${pending}）`)
  try {
    const summary = await itemAutoMatchService.runBatch(500, 6)
    log(`第 ${round} 批完成：${JSON.stringify(summary).slice(0, 200)}`)
  } catch (e: any) {
    log(`批次异常：${e?.message?.slice(0, 150)}——60s 后继续`)
    await new Promise(r => setTimeout(r, 60_000))
  }
}
log(`加速器退出，共 ${round} 批`)
process.exit(0)
