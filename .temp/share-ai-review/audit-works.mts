/**
 * AI 作业审计器：对最近一批审查结果做程序化交叉核验（只读）
 *  1. 证据真实性：works[].evidence 的关键片段是否真实存在于 fileTree（防幻觉）
 *  2. 覆盖率对照：fileTree 一级目录 vs works 判定，输出并排表供人工判漏识
 *  3. TMDB 命中率与字段完整性
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-ai-review/audit-works.mts [最近N条，默认12]
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

function findAppRoot(): string {
  const scriptDir = import.meta.url ? dirname(fileURLToPath(import.meta.url)) : process.cwd()
  const candidates: string[] = []
  let dir = scriptDir
  for (let i = 0; i < 6; i++) {
    candidates.push(resolve(dir, 'backend/apps/crossPlatformBackend'), resolve(dir, 'apps/crossPlatformBackend'), dir)
    dir = dirname(dir)
  }
  for (const c of candidates) {
    if (fs.existsSync(resolve(c, 'src/config/db.ts'))) return c
  }
  throw new Error('找不到 app 根')
}
const APP_ROOT = findAppRoot()
const requireApp = createRequire(resolve(APP_ROOT, 'package.json'))
requireApp('dotenv').config({ path: resolve(APP_ROOT, '.env') })
const fileUrl = (rel: string) => pathToFileURL(resolve(APP_ROOT, rel.match(/crossPlatformBackend\/(src\/.+)$/)?.[1] ?? rel))

const RECENT = Number(process.argv[2] || 12)
const db = (await import(fileUrl('src/config/db.ts'))).default
const { Op } = requireApp('sequelize')
const rows: any[] = await db.models.Share.findAll({
  where: { aiReviewStatus: { [Op.ne]: null } },
  order: [['aiReviewedAt', 'DESC']],
  limit: RECENT
})

// fileTree → 路径行 + 一级摘要
function flatten(tree: any): { lines: string[]; topDirs: string[]; fileCount: number } {
  const lines: string[] = []
  const topDirs: string[] = []
  let fileCount = 0
  const walk = (n: any, p: string, depth: number) => {
    if (lines.length > 1200) return
    const label = n.type === 'dir' ? `${n.name}/` : n.name
    lines.push(p + label)
    if (n.type === 'file') fileCount++
    if (depth === 1 && n.type === 'dir') topDirs.push(n.name)
    if (Array.isArray(n.children)) for (const c of n.children) walk(c, p + '  ', depth + 1)
  }
  walk(tree, '', 0)
  return { lines, topDirs, fileCount }
}

let evidenceOk = 0
let evidenceBad = 0
let tmdbHit = 0
let tmdbMiss = 0

for (const row of rows) {
  const s = row.toJSON()
  const r = s.aiReviewResult || {}
  const works = Array.isArray(r.works) ? r.works : []
  console.log(`\n===== ${s.title?.slice(0, 34)} [${s.aiReviewStatus}] works=${works.length} =====`)
  if (!s.fileTree?.tree) {
    console.log('  (无 fileTree，跳过)')
    continue
  }
  const { lines, topDirs, fileCount } = flatten(s.fileTree.tree)
  const allText = lines.join('\n')

  for (const w of works) {
    // 证据核验：取 evidence 中最长的路径段（按 / 和空格切分找最长的 3 段以上 token 组合）
    const ev = String(w.evidence || '')
    // 归一化：小写、去空格差异；用 evidence 中出现的一个显著 token（长度≥6 的连续字母数字串）做存在性检查
    const tokens = ev.toLowerCase().match(/[a-z0-9\u4e00-\u9fa5]{5,}/g) || []
    const found = tokens.length === 0 ? true : tokens.some((t: string) => allText.toLowerCase().includes(t))
    if (found) evidenceOk++
    else evidenceBad++
    const hit = w.tmdbId > 0 && !w.notFound
    if (hit) tmdbHit++
    else tmdbMiss++
    console.log(
      `  ${found ? '✓证' : '✗幻觉'} ${hit ? 'tmdb:' + w.tmdbId : '未命中'} | ${w.title} | ${w.seasonNumber ? 'S' + w.seasonNumber + ' ' : ''}${w.episodesCount ? w.episodesCount + '集' : w.episodes ?? ''} | ev: ${ev.slice(0, 60)}`
    )
  }
  // 一级目录 vs works 标题并排（人工判漏识用）
  console.log(`  [一级目录 ${topDirs.length} 个] ${topDirs.slice(0, 12).join(' | ') || '(根下直接是文件)'}`)
  console.log(`  [works 标题] ${works.map((w: any) => w.title).join(' | ')}`)
}
console.log(`\n===== 审计汇总 =====`)
console.log(`证据核验: ✓${evidenceOk} / ✗幻觉${evidenceBad}`)
console.log(`TMDB 命中: ${tmdbHit} / 未命中 ${tmdbMiss}`)
process.exit(0)
