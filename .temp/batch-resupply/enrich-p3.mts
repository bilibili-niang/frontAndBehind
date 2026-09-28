/**
 * P3 洗刷（精简管线）：规则 judgeLegal 全量 + TMDB enrichByTitle 自动匹配（本地跑，kind 由 TMDB 反推）
 *
 * 目标：13015 条无树平台资源，把 agent 依赖压到最小——
 *   - judgeLegal 强词 illegal → offline_illegal（不 enrich，省 TMDB 配额）
 *   - judgeLegal 弱词 suspicious → suspicious
 *   - legal → enrichByTitle（300ms 间隔 + tmdb_meta_cache 缓存）：
 *       matched → kind=meta.mediaType 自动确定（agent 无需参与）
 *       notFound → 记入待 agent 集（p3-agent-pending.tsv）
 * 输出：p3-enrich-result.json（全量判定）+ p3-agent-pending.tsv（agent 兜底清单）
 * 用法：../../node_modules/.bin/tsx ../../../.temp/batch-resupply/enrich-p3.mts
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

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const Share = (db as any).models.Share
const { judgeLegal } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/CodeReview/legal.js')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')

const INTERVAL = 300
const CONCURRENCY = 4 // TMDB 反代并发 worker（enrichByTitle 内部 LRU+单飞+缓存，并发安全）

function log(msg: string) { console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`) }

/** 单条处理：规则 legal 判定 + TMDB 匹配（结果进 result 数组由调用方收集） */
async function processOne(r: any, stats: any, agentPending: string[]): Promise<any> {
  const id = String(r.id)
  const title = String(r.title || '').trim()
  const legalPre = judgeLegal({ title, treeNames: [] })
  let verdict = legalPre.legal
  const conf = legalPre.legalConfidence
  let kind: string | null = null
  let tmdbId: number | null = null
  let year: number | null = null

  if (verdict === 'illegal') {
    stats.illegal++
  } else if (verdict === 'suspicious') {
    stats.suspicious++
  } else {
    try {
      const meta: any = await tmdbMetaService.enrichByTitle(title)
      if (meta && !meta.notFound && Number(meta.tmdbId) > 0) {
        stats.matched++
        kind = meta.mediaType === 'tv' ? 'tv' : 'movie'
        tmdbId = Number(meta.tmdbId)
        year = meta.year ?? null
      } else {
        stats.notFound++
        agentPending.push(`${id}\t${r.platform}\t${title}`)
      }
    } catch {
      stats.notFound++
      agentPending.push(`${id}\t${r.platform}\t${title}`)
    }
    await new Promise(res => setTimeout(res, INTERVAL))
  }
  return { id, platform: r.platform, title, verdict, conf, kind, tmdbId, year }
}

async function main() {
  const rows = (await Share.findAll({
    where: { status: 1, deletedAt: null, platform: { [Op.in]: ['TIANYI', 'PAN_115', 'OTHER', 'CMCC', 'PAN_123'] }, aiReviewStatus: null },
    attributes: ['id', 'platform', 'title'],
    order: [['id', 'ASC']],
    raw: true
  })) as any[]
  log(`P3 目标 ${rows.length} 条，并发 ${CONCURRENCY}`)

  const result: any[] = []
  const agentPending: string[] = []
  const stats = { illegal: 0, suspicious: 0, matched: 0, notFound: 0 }
  let cursor = 0
  let done = 0

  async function worker() {
    while (cursor < rows.length) {
      const r = rows[cursor++]
      const out = await processOne(r, stats, agentPending)
      result.push(out)
      done++
      if (done % 200 === 0) log(`进度 ${done}/${rows.length}（违法${stats.illegal} 可疑${stats.suspicious} 匹配${stats.matched} 未中${stats.notFound}）`)
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

  writeFileSync(new URL('./p3-enrich-result.json', import.meta.url), JSON.stringify(result), 'utf-8')
  writeFileSync(new URL('./p3-agent-pending.tsv', import.meta.url), agentPending.join('\n'), 'utf-8')
  log(`完成：${JSON.stringify(stats)}，待 agent 兜底 ${agentPending.length} 条`)
  process.exit(0)
}
main().catch(e => { console.error('P3 enrich 失败:', e?.message || e); process.exit(1) })
