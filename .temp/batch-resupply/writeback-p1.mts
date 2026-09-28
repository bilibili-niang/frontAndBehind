/**
 * P1 磁力洗刷第三步：汇总子 agent 审查结果 → 写 aiReviewStatus/aiReviewResult/aiReviewedAt → 过审者批量上架
 *
 * 判定映射（对齐 AiReviewService mapStatus 语义）：
 *   agent illegal & conf>=0.85 → offline_illegal（保持下架，违法台账）
 *   agent illegal & conf<0.85  → suspicious（保持下架，人工台账）
 *   agent suspicious           → suspicious
 *   agent legal                → passed → status 1→0 上架
 *   legalPre(规则引擎) illegal 而 agent legal → 冲突，保守降级 suspicious
 *
 * 写库边界对齐 AiReviewService（只写 aiReview 三列；上架额外写 status）。
 * 用法：../../node_modules/.bin/tsx ../../../.temp/batch-resupply/writeback-p1.mts [--dry]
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

interface ReviewItem { id: string; verdict: 'legal' | 'illegal' | 'suspicious'; conf: number; category: string | null; reason: string }

function loadReviews(): Map<string, ReviewItem> {
  const map = new Map<string, ReviewItem>()
  for (let i = 1; i <= 4; i++) {
    const f = new URL(`p1-review-batch-${i}.json`, BASE)
    if (!existsSync(f)) { console.log(`批次${i} 文件缺失，跳过`); continue }
    const arr = JSON.parse(readFileSync(f, 'utf-8')) as ReviewItem[]
    for (const r of arr) map.set(String(r.id), r)
    console.log(`批次${i}: ${arr.length} 条`)
  }
  return map
}

async function main() {
  const reviews = loadReviews()
  const source = JSON.parse(readFileSync(new URL('p1-magnet-review.json', BASE), 'utf-8')) as any[]
  console.log(`清单 ${source.length} 条，审查结果 ${reviews.size} 条`)

  const buckets: Record<string, string[]> = { offline_illegal: [], suspicious: [], passed: [] }
  const details: Array<{ id: string; ai: string; verdict: string; conf: number; reason: string }> = []

  for (const row of source) {
    const id = String(row.id)
    const rv = reviews.get(id)
    if (!rv) { buckets.suspicious.push(id); details.push({ id, ai: 'suspicious', verdict: 'missing', conf: 0, reason: '无审查结果兜底' }); continue }
    let ai: string
    if (rv.verdict === 'illegal' && rv.conf >= 0.85) ai = 'offline_illegal'
    else if (rv.verdict === 'illegal') ai = 'suspicious'
    else if (rv.verdict === 'suspicious') ai = 'suspicious'
    else {
      // agent legal，但规则引擎强命中 illegal → 保守降级
      ai = row.legalPre?.verdict === 'illegal' ? 'suspicious' : 'passed'
    }
    buckets[ai].push(id)
    details.push({ id, ai, verdict: rv.verdict, conf: rv.conf, reason: rv.reason || '' })
  }

  console.log('判定分布:', JSON.stringify({
    offline_illegal: buckets.offline_illegal.length,
    suspicious: buckets.suspicious.length,
    passed: buckets.passed.length
  }))
  console.log('非法/可疑样例:', details.filter(d => d.ai !== 'passed').slice(0, 10).map(d => `${d.id.slice(0, 8)} ${d.ai} ${d.reason}`))

  if (DRY) { console.log('（dry 模式，未写库）'); process.exit(0) }

  const now = new Date()
  const writeAi = async (ids: string[], status: string) => {
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500)
      const byId = new Map(details.map(d => [d.id, d]))
      // 逐条写 aiReviewResult（每条内容不同）
      for (const id of chunk) {
        const d = byId.get(id)!
        const result = {
          engine: 'zcode-agent',
          legal: { verdict: d.verdict, conf: d.conf, reason: d.reason },
          legalPre: (source.find(s => String(s.id) === id) || {}).legalPre ?? null,
          batch: 'p1-magnet'
        }
        await Share.update(
          { aiReviewStatus: status, aiReviewResult: result, aiReviewedAt: now },
          { where: { id }, fields: ['aiReviewStatus', 'aiReviewResult', 'aiReviewedAt'] } as any
        )
      }
    }
  }

  await writeAi(buckets.offline_illegal, 'offline_illegal')
  await writeAi(buckets.suspicious, 'suspicious')
  console.log(`aiReview 写回完成（offline_illegal ${buckets.offline_illegal.length} / suspicious ${buckets.suspicious.length}）`)

  // 过审上架：分批 500，仅 ls 不限（磁力格式校验已 VALID/UNCHECKED 皆可——63 条失效除外）
  const passedSet = new Set(buckets.passed)
  const toShelf = (source as any[]).filter(r => passedSet.has(String(r.id)) && Number(r.linkStatus) !== 2).map(r => String(r.id))
  const skippedInvalid = passedSet.size - toShelf.length
  console.log(`上架候选 ${toShelf.length} 条（剔除失效 ${skippedInvalid} 条）`)
  for (let i = 0; i < toShelf.length; i += 500) {
    const chunk = toShelf.slice(i, i + 500)
    await Share.update({ status: 0 }, { where: { id: { [Op.in]: chunk } }, fields: ['status'] } as any)
    console.log(`  上架批次 ${i / 500 + 1}: ${chunk.length} 条`)
  }

  // 台账
  const prog = JSON.parse(readFileSync(new URL('progress.json', BASE), 'utf-8'))
  prog.p1 = {
    ...prog.p1,
    agentReview: 'done',
    writeBack: 'done',
    onShelf: 'done',
    distribution: { offline_illegal: buckets.offline_illegal.length, suspicious: buckets.suspicious.length, passed: buckets.passed.length },
    shelved: toShelf.length,
    skippedInvalid,
    finishedAt: new Date().toISOString()
  }
  writeFileSync(new URL('progress.json', BASE), JSON.stringify(prog, null, 2), 'utf-8')
  console.log('P1 完成')
  process.exit(0)
}

main().catch(e => { console.error('写回失败:', e?.message || e); process.exit(1) })
