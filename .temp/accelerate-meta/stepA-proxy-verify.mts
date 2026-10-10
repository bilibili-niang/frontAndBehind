/**
 * metaEnrich 本地加速 · Step A：代理链路验证（3 条小批）
 *
 * 网络前提（2026-10-10 23:4x 实测）：
 *   - Clash Verge mixed-port 127.0.0.1:7897 存活，经代理 TMDB 1.7s / GoogleBooks / Bangumi 全通
 *   - 直连 TMDB/Bangumi/GoogleBooks 不通（墙外）
 * 代理注入方式（零改动 src）：
 *   - NODE_USE_ENV_PROXY=1 + HTTPS_PROXY → 覆盖 providers 的原生 fetch（undici 原生支持）
 *   - https.globalAgent 换 HttpsProxyAgent → 覆盖 TmdbMetaService 的 https.get
 *   - NO_PROXY 排除国内域名（优酷/豆瓣等走直连更稳）
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_USE_ENV_PROXY=1 HTTP_PROXY=http://127.0.0.1:7897 HTTPS_PROXY=http://127.0.0.1:7897 \
 *   NO_PROXY="localhost,127.0.0.1,youku.com,douban.com,doubanio.com,quark.cn,alipan.com,aliyundrive.com,baidu.com" \
 *   npx tsx ../../../.temp/accelerate-meta/stepA-proxy-verify.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

// TMDB 的 https.get 走代理：全局 agent 替换（在服务 import 前执行）
const https = requireFromApp('https')
const { HttpsProxyAgent } = requireFromApp('https-proxy-agent')
const proxyUrl = process.env.HTTPS_PROXY || 'http://127.0.0.1:7897'
https.globalAgent = new HttpsProxyAgent(proxyUrl)
console.log(`[proxy] https.globalAgent → ${proxyUrl}`)

const t0 = Date.now()
const log = (msg: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${msg}`)

const { metaEnrichService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaEnrichService/index.js')
const svc = metaEnrichService as any
const isRunning = () => svc.isRunning()

log(`队列（前）: ${await metaEnrichService.countQueue()}`)

const start = await svc.startJob({ limit: 3 })
log(`startJob → jobId=${start.jobId.slice(0, 8)}… total=${start.total}`)
if (!start.jobId) { console.log('无可处理条目'); process.exit(0) }

while (isRunning()) await new Promise(r => setTimeout(r, 2000))
log('批次完成')
const s = svc.state ?? {}
log(`结果：enriched=${s.enriched} notFound=${s.notFound} skipped=${s.skipped} failed=${s.failed}`)
log(`队列（后）: ${await metaEnrichService.countQueue()}`)
log('✓ 若 enriched/notFound 正常推进（无成片 failed/超时），代理链路验证通过，可跑 Step B 全量')
process.exit(0)
