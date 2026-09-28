/**
 * P3 洗刷落库：汇总 enrich-p3 结果 → 写 aiReview 三列 → syncShareItems 建边 → 过审批量上架
 *
 * 输入：p3-enrich-result.json（规则+TMDB 判定）+ p3-review-agent.tsv（agent 兜底集结果，若有）
 * 语义：
 *   illegal(≥0.85) → offline_illegal（保持下架）
 *   illegal(<0.85) / suspicious → suspicious（保持下架，人工台账）
 *   legal + TMDB matched → works=[{title,mediaType,seasonNumber,tmdbId,...}] → syncShareItems 建边 → 上架
 *   legal + notFound（agent 兜底后有 works）→ 同上（t: 键 pending 态条目）
 *   legal + notFound（agent 判可疑）→ suspicious 保持下架
 * 用法：../../node_modules/.bin/tsx ../../../.temp/batch-resupply/writeback-p3.mts [--dry]
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const DRY = process.argv.includes('--dry')
const BASE = new URL('.', import.meta.url)

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const Share = (db as any).models.Share
const { shareItemService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.js')

interface EnrichRow { id: string; platform: string; title: string; verdict: string; conf: number; kind: string | null; tmdbId: number | null; year: number | null }

async function main() {
  const rows = JSON.parse(readFileSync(new URL('p3-enrich-result.json', BASE), 'utf-8')) as EnrichRow[]
  console.log(`enrich 结果 ${rows.length} 条`)

  // agent 兜底集结果（可选）：id\tposition\tkind\tverdict\tconf\tclean_title\tseason
  const agentMap = new Map<string, { kind: string; verdict: string; conf: number; clean: string; season: number }>()
  const agentFile = new URL('p3-review-agent.tsv', BASE)
  if (existsSync(agentFile)) {
    for (const line of readFileSync(agentFile, 'utf-8').split('\n')) {
      const [id, , kind, verdict, conf, clean, season] = line.split('\t')
      if (id) agentMap.set(id.trim(), { kind: kind || 'movie', verdict: (verdict || 'legal').trim(), conf: Number(conf) || 0.5, clean: (clean || '').trim(), season: Number(season) || 0 })
    }
    console.log(`agent 兜底结果 ${agentMap.size} 条`)
  }

  const buckets: Record<string, string[]> = { offline_illegal: [], suspicious: [], passed: [] }
  const worksMap = new Map<string, any[]>()
  const stats = { illegal: 0, suspicious: 0, passedMatched: 0, passedNotFound: 0 }

  for (const r of rows) {
    const id = String(r.id)
    const ag = agentMap.get(id)
    // 最终 verdict：agent 兜底集以 agent 为准；否则用规则结果
    const verdict = ag ? ag.verdict : r.verdict
    const conf = ag ? ag.conf : r.conf
    let ai: string
    if (verdict === 'illegal' && conf >= 0.85) ai = 'offline_illegal'
    else if (verdict === 'illegal') ai = 'suspicious'
    else if (verdict === 'suspicious') ai = 'suspicious'
    else ai = 'passed'

    if (ai !== 'passed') {
      buckets[ai].push(id)
      if (ai === 'offline_illegal') stats.illegal++
      else stats.suspicious++
      continue
    }

    // works 构造：matched 用 TMDB 结果；notFound 用 agent 的 clean_title/kind（或原题+movie 兜底）
    const title = ag?.clean || r.title
    const kind = ag?.kind || r.kind || 'movie'
    const season = ag?.season ?? 0
    const work: any = {
      title,
      mediaType: kind,
      seasonNumber: kind === 'tv' ? season : 0,
      year: r.year ?? null,
      originalTitle: null,
      evidence: r.title
    }
    if (r.tmdbId) {
      work.tmdbId = r.tmdbId
      work.source = 'tmdb'
      stats.passedMatched++
    } else {
      work.notFound = kind === 'movie' || kind === 'tv'
      stats.passedNotFound++
      if (!ag) {
        // 无 agent 结果且未匹配 → 识别质量未知，保守不上架
        buckets.suspicious.push(id)
        stats.passedNotFound--
        stats.suspicious++
        continue
      }
    }
    buckets.passed.push(id)
    worksMap.set(id, [work])
  }

  console.log('判定分布:', JSON.stringify({
    offline_illegal: buckets.offline_illegal.length,
    suspicious: buckets.suspicious.length,
    passed: buckets.passed.length,
    ...stats
  }))
  if (DRY) { console.log('（dry：未写库）'); process.exit(0) }

  // 1. aiReview 三列写回
  const byId = new Map(rows.map(r => [String(r.id), r]))
  const now = new Date()
  for (const status of ['offline_illegal', 'suspicious', 'passed'] as const) {
    for (const id of buckets[status]) {
      const r = byId.get(id)
      const ag = agentMap.get(id)
      const result: any = {
        engine: ag ? 'zcode-agent' : 'code-rule+tmdb',
        legal: { verdict: ag?.verdict ?? r!.verdict, conf: ag?.conf ?? r!.conf },
        kind: ag?.kind ?? r!.kind ?? null,
        batch: 'p3-notree'
      }
      await Share.update({ aiReviewStatus: status, aiReviewResult: result, aiReviewedAt: now }, { where: { id }, fields: ['aiReviewStatus', 'aiReviewResult', 'aiReviewedAt'] } as any)
    }
  }
  console.log('aiReview 写回完成')

  // 2. 建边（syncShareItems，identify-magnets 同款写法：meta=null，works 自带 tmdbId）
  let edged = 0
  for (const [id, works] of worksMap) {
    try {
      await shareItemService.syncShareItems(id, null, works)
      edged++
      if (edged % 500 === 0) console.log(`  建边进度 ${edged}`)
    } catch (e: any) {
      console.error(`  建边失败 id=${id}: ${e?.message || e}`)
    }
  }
  console.log(`建边完成 ${edged}/${worksMap.size}`)

  // 3. 过审上架（分批 500）
  for (let i = 0; i < buckets.passed.length; i += 500) {
    const chunk = buckets.passed.slice(i, i + 500)
    await Share.update({ status: 0 }, { where: { id: { [Op.in]: chunk } }, fields: ['status'] } as any)
    console.log(`  上架批次 ${Math.floor(i / 500) + 1}: ${chunk.length} 条`)
  }

  const prog = JSON.parse(readFileSync(new URL('progress.json', BASE), 'utf-8'))
  prog.p3 = {
    ...prog.p3,
    writeBack: 'done',
    onShelf: 'done',
    distribution: { offline_illegal: buckets.offline_illegal.length, suspicious: buckets.suspicious.length, passed: buckets.passed.length },
    edged,
    finishedAt: new Date().toISOString()
  }
  writeFileSync(new URL('progress.json', BASE), JSON.stringify(prog, null, 2), 'utf-8')
  console.log('P3 完成')
  process.exit(0)
}
main().catch(e => { console.error('P3 落库失败:', e?.message || e); process.exit(1) })
