/**
 * P2 洗刷：夸克/阿里/百度 下架资源 链接验活 + 建文件树（本地直连生产库，三平台并行 worker）
 *
 * 每条资源：verifyPanLink(fetchTree=true) → 写 linkStatus/linkCheckedAt/linkCheckReason/fileTree
 * 写库字段与 ShareLinkCheckService 单条处理完全一致（index.ts:150-160）。
 * 断点续跑：按 linkStatus=0（UNCHECKED）捞取，跑过不再捞；ERROR(3) 重跑轮可捞回（--retry-error）。
 * 风控：同平台内串行 + 800ms 间隔（阿里实测 300ms 即限频）；平台间并行互不影响。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/batch-resupply/probe-pan-links.mts [--platform=QUARK] [--limit=200] [--retry-error]
 * 后台长跑：nohup 或 Bash run_in_background；SIGINT 优雅停止（当前条写完即退）。
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const args = process.argv.slice(2)
const argOf = (k: string, d?: string) => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1] ?? d
const ONLY_PLATFORM = argOf('platform')
const TOTAL_LIMIT = Number(argOf('limit', '0')) // >0 时每平台最多处理 N 条（试跑用）
const RETRY_ERROR = args.includes('--retry-error')
const INTERVAL_MS = 800

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { verifyPanLink } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panLinkChecker.js')
const { buildFileTreeColumn } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/fileTreeColumn.js')
const Share = (db as any).models.Share

const PLATFORMS = ONLY_PLATFORM ? [ONLY_PLATFORM] : ['QUARK', 'ALIYUN', 'BAIDU']
let stopping = false
process.on('SIGINT', () => { console.log('\n[SIGINT] 当前条写完后退出…'); stopping = true })

const stats: Record<string, { valid: number; invalid: number; error: number; tree: number; done: number }> = {}
for (const p of PLATFORMS) stats[p] = { valid: 0, invalid: 0, error: 0, tree: 0, done: 0 }

function log(msg: string) {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)
}

async function fetchBatch(platform: string, limit: number) {
  const where: any = {
    platform,
    status: 1, // 只洗下架态
    deletedAt: null,
    linkStatus: RETRY_ERROR ? { [Op.in]: [0, 3] } : 0
  }
  return Share.findAll({ where, attributes: ['id', 'url', 'extractCode'], limit, order: [['createdAt', 'ASC']], raw: true }) as Promise<any[]>
}

async function processOne(row: any) {
  const result = await verifyPanLink(String(row.url), { extractCode: row.extractCode || undefined, fetchTree: true })
  const payload: Record<string, any> = {
    linkStatus: result.linkStatus,
    linkCheckedAt: new Date(),
    linkCheckReason: String(result.reason || '').slice(0, 255)
  }
  const fileTree = buildFileTreeColumn(result)
  if (fileTree) payload.fileTree = fileTree
  await Share.update(payload, { where: { id: String(row.id) }, fields: Object.keys(payload) } as any)
  return { linkStatus: result.linkStatus, hasTree: !!fileTree }
}

async function platformWorker(platform: string) {
  const LOOP = 200 // 每轮捞 200 条，捞空为止
  let processed = 0
  for (let round = 0; ; round++) {
    if (stopping) return
    const rows = await fetchBatch(platform, TOTAL_LIMIT > 0 ? Math.min(LOOP, TOTAL_LIMIT - processed) : LOOP)
    if (!rows.length) { log(`[${platform}] 捞空，完成`); return }
    log(`[${platform}] 第${round + 1}轮 ${rows.length} 条`)
    for (const row of rows) {
      if (stopping) return
      try {
        const r = await processOne(row)
        const s = stats[platform]
        s.done++
        if (r.linkStatus === 1) s.valid++
        else if (r.linkStatus === 2) s.invalid++
        else s.error++
        if (r.hasTree) s.tree++
        if (s.done % 25 === 0) log(`[${platform}] 已处理 ${s.done}（活${s.valid}/失效${s.invalid}/异常${s.error}/建树${s.tree}）`)
      } catch (e: any) {
        log(`[${platform}] 单条异常 id=${row.id}: ${e?.message || e}`)
        stats[platform].error++
      }
      processed++
      if (TOTAL_LIMIT > 0 && processed >= TOTAL_LIMIT) { log(`[${platform}] 达到试跑上限 ${TOTAL_LIMIT}，退出`); return }
      await new Promise(r => setTimeout(r, INTERVAL_MS))
    }
  }
}

async function main() {
  log(`启动平台 worker：${PLATFORMS.join('/')}（retryError=${RETRY_ERROR}，间隔 ${INTERVAL_MS}ms）`)
  await Promise.all(PLATFORMS.map(p => platformWorker(p)))
  log('全部完成：' + JSON.stringify(stats))
  process.exit(0)
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exit(1) })
