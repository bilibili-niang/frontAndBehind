/**
 * 代码审查 vs AI 审查 真库对齐率探针
 *
 * 用法（app 目录下跑，@/ 别名生效）：
 *   cd backend/apps/crossPlatformBackend
 *   pnpm exec tsx ../../.temp/code-review-dev/compare-ai.mts [样本数=200] [随机种子]
 *
 * 流程：随机抽已审资源（有树）→ codeReviewService.review → 与 aiReviewResult/aiReviewStatus
 * 对比 → 输出 status/match/legal 一致率 + works 标题双向命中率 + 分歧样例
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { codeReviewService } from '@/service/Share/CodeReview'
import type { FileTreeNode } from '@/schema/share/Share'

// 脚本位置 .temp/code-review-dev/ → 仓库根 = ../..；app 目录独立解析，cwd 无关
const HERE = resolve(new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const APP_DIR = resolve(HERE, '../../backend/apps/crossPlatformBackend')
const require = createRequire(resolve(APP_DIR, 'package.json'))
const mysql = require('mysql2/promise')

const env = Object.fromEntries(
  readFileSync(resolve(APP_DIR, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)

const SAMPLE = Number(process.argv[2] || 200)

// 与 AiReviewService.mapStatus 同阈值的状态机（代码审查结果 → 状态）
const TH_LEGAL = 0.85
const TH_UNBIND = 0.85
function mapStatus(r: Record<string, any>, manualMatch: boolean): string {
  if (r.legal === 'illegal' && r.legalConfidence >= TH_LEGAL) return 'offline_illegal'
  if (r.match === 'mismatch' && r.matchConfidence >= TH_UNBIND && !manualMatch) return 'unbound'
  if (r.match === 'mismatch' || r.match === 'uncertain' || r.legal === 'suspicious') return 'suspicious'
  return 'passed'
}

// 轻量 dice（与 titleMatcher 同公式，避免探针拖入 tmdb 服务链）
function dice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0
  const bg = (s: string) => {
    const set = new Set<string>()
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2))
    return set
  }
  const A = bg(a)
  const B = bg(b)
  let inter = 0
  for (const g of A) if (B.has(g)) inter++
  return (2 * inter) / (A.size + B.size)
}
const cleanLite = (s: string) =>
  String(s || '')
    .toLowerCase()
    .replace(/（[^（]*）|\([^()]*\)|【[^【]*】|\[[^\[\]]*\]/g, ' ')
    .replace(/\d{1,2}\s*季|第\s*[0-9一二三四五六七八九十]+\s*季|s\d{1,2}/gi, ' ')
    .replace(/[^\p{Script=Han}a-z0-9]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  user: env.USER_NAME,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME
})

const parseMaybe = (v: unknown) => (typeof v === 'string' ? JSON.parse(v as string) : v)

const [rows]: any[] = await conn.query(
  `SELECT id, title, manualMatch, tmdbMeta, fileTree, aiReviewStatus, aiReviewResult
     FROM share
    WHERE deletedAt IS NULL AND aiReviewStatus IS NOT NULL AND aiReviewStatus IN ('passed','unbound','suspicious','offline_illegal')
      AND fileTree IS NOT NULL
    ORDER BY RAND() LIMIT ${SAMPLE}`
)
console.log(`抽样 ${rows.length} 条已审资源`)

const CATEGORIES = [{ slug: 'pan-resource', name: '网盘资源' }]
const stat = { n: 0, statusAgree: 0, matchAgree: 0, matchTotal: 0, legalAgree: 0, workCovSum: 0, workCovN: 0, aiCovSum: 0 }
const disagreements: string[] = []

for (const row of rows) {
  const tree = parseMaybe(row.fileTree)?.tree as FileTreeNode | null
  if (!tree) continue
  const ai = parseMaybe(row.aiReviewResult) || {}
  const meta = parseMaybe(row.tmdbMeta)
  const result = codeReviewService.review({
    title: row.title,
    platform: 'QUARK',
    tmdbMeta: meta ? { title: meta.title, originalTitle: meta.originalTitle ?? null, mediaType: meta.mediaType, year: meta.year ?? null } : null,
    tree,
    categories: CATEGORIES
  })
  if (!result) continue
  stat.n++
  const myStatus = mapStatus(result, Boolean(meta?.manualMatched || row.manualMatch))
  if (myStatus === row.aiReviewStatus) stat.statusAgree++
  else if (disagreements.length < 15) {
    disagreements.push(
      `[${row.aiReviewStatus}→${myStatus}] ${String(row.title).slice(0, 30)} | match:${ai.match}/${result.match} legal:${ai.legal}/${result.legal} works:${(ai.works || []).length}/${result.worksCount}`
    )
  }
  if (ai.match) {
    stat.matchTotal++
    if (ai.match === result.match) stat.matchAgree++
  }
  if (ai.legal) {
    const norm = (v: string) => (v === 'illegal' ? 'illegal' : v === 'suspicious' ? 'suspicious' : 'legal')
    if (norm(ai.legal) === norm(result.legal as string)) stat.legalAgree++
  }
  // works 双向命中率（cleanLite 后 dice≥0.75 记命中）
  const aiWorks: string[] = (ai.works || []).map((w: any) => cleanLite(w.aiTitle || w.title)).filter(Boolean)
  const myWorks: string[] = result.works.map((w: any) => cleanLite(String(w.title))).filter(Boolean)
  const hit = (t: string, pool: string[]) => pool.some((p) => p === t || dice(p, t) >= 0.75)
  if (aiWorks.length > 0 && myWorks.length > 0) {
    stat.workCovN++
    stat.workCovSum += aiWorks.filter((t) => hit(t, myWorks)).length / aiWorks.length
    stat.aiCovSum += myWorks.filter((t) => hit(t, aiWorks)).length / myWorks.length
  }
}

const pct = (a: number, b: number) => (b === 0 ? '-' : `${((a / b) * 100).toFixed(1)}%`)
console.log(`== 对齐率（n=${stat.n}）==`)
console.log(`status 一致: ${pct(stat.statusAgree, stat.n)}`)
console.log(`match 一致:  ${pct(stat.matchAgree, stat.matchTotal)} (${stat.matchAgree}/${stat.matchTotal})`)
console.log(`legal 一致:  ${pct(stat.legalAgree, stat.n)}`)
console.log(`works 命中 AI 侧（代码覆盖 AI 清单）: ${pct(stat.workCovSum, stat.workCovN)}`)
console.log(`works 代码侧被 AI 覆盖:               ${pct(stat.aiCovSum, stat.workCovN)}`)
console.log('== status 分歧样例（前 15）==')
disagreements.forEach((d) => console.log('  ' + d))

await conn.end()
