/**
 * AI 资源类型清洗 M4 落地写库脚本（.docs/09-20 §3.2 抽检通过后执行）
 *
 * 数据源：report/content-type-judgments-<日期>.jsonl（dry-run 判定结果，含 LLM 兜底终版）
 * 写库范围（按置信分级，抽检结论：高置信 100% / 中置信 ~90% 通过，低置信不写）：
 *   - 伪影片边（tmdbId≤0）且 confidence≥0.7：
 *       needsWrite=true（kind 与现有 mediaType 不同）→ UPDATE film.mediaType + 判定来源/置信度
 *       needsWrite=false（kind 保持）→ 仅补 contentTypeSource/contentConfidence 判定标记
 *   - confidence<0.7：跳过（保持现状，前端继续按 movie 伪影片剔除）
 *   - 正边（tmdbId>0）：天然跳过（TMDB 已确认）
 *
 * 幂等：UPDATE 同值安全，可重复跑。
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/apply.mts            # 正式写库
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/apply.mts --dry     # 只统计不写
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

const args = process.argv.slice(2)
const DRY = args.includes('--dry')
/** --day YYYY-MM-DD：判定文件日期（默认 2026-09-20 兼容 M4 批次；§5.5 重判批次传当天日期） */
const DAY = (() => { const i = args.indexOf('--day'); return i >= 0 && args[i + 1] ? args[i + 1] : '2026-09-20' })()
const TAG = (() => { const i = args.indexOf('--tag'); return i >= 0 && args[i + 1] ? `-${args[i + 1]}` : '' })()
const CONF_FLOOR = 0.7

const jsonlPath = path.resolve(__dirname, 'report', `content-type-judgments-${DAY}${TAG}.jsonl`)
const judgments: Array<Record<string, any>> = fs
  .readFileSync(jsonlPath, 'utf-8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l))

const eligible = judgments.filter((j) => Number(j.tmdbId) <= 0 && Number(j.confidence) >= CONF_FLOOR)
const typeChange = eligible.filter((j) => Boolean(j.needsWrite))
const markOnly = eligible.filter((j) => !j.needsWrite)
const skipped = judgments.filter((j) => Number(j.tmdbId) <= 0 && Number(j.confidence) < CONF_FLOOR)

console.log(`判定总数 ${judgments.length}；伪影片边 ${judgments.filter((j) => Number(j.tmdbId) <= 0).length}`)
console.log(`写库范围（conf≥${CONF_FLOOR}）：类型变更 ${typeChange.length} + 标记 ${markOnly.length}；低置信跳过 ${skipped.length}`)
if (DRY) {
  const dist = new Map<string, number>()
  for (const j of eligible) dist.set(String(j.kind), (dist.get(String(j.kind)) ?? 0) + 1)
  console.log('目标分布：', [...dist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(' / '))
  console.log('--dry 模式，未写库')
  process.exit(0)
}

const ShareFilm = db.models.ShareFilm

/** 幂等补列：本地/dev 库未重启过新代码时 sync({alter:true}) 没跑过，这里按需 ALTER（与 ShareFilm.ts 列定义一致） */
async function ensureColumns(): Promise<void> {
  const qi = db.getQueryInterface()
  const desc = (await qi.describeTable('share_film')) as Record<string, unknown>
  const need: Array<[string, string]> = []
  if (!desc.contentTypeSource) need.push(['contentTypeSource', "VARCHAR(20) NULL COMMENT '内容类型判定来源：rule/llm/领域API'"])
  if (!desc.contentConfidence) need.push(['contentConfidence', 'DOUBLE NULL COMMENT "内容类型判定置信度 0~1"'])
  if (!desc.extraMeta) need.push(['extraMeta', 'JSON NULL COMMENT "领域差异元数据"'])
  for (const [col, def] of need) {
    await qi.addColumn('share_film', col, { type: def } as any)
    console.log(`已补列 share_film.${col}`)
  }
}

await ensureColumns()

let changed = 0
let marked = 0
let missing = 0
for (const j of eligible) {
  const via = String(j.via)
  const source = via.startsWith('llm')
    ? 'llm'
    : via.startsWith('provider-googlebooks')
      ? 'googlebooks'
      : via.startsWith('provider-rawg')
        ? 'rawg'
        : 'rule'
  const patch: Record<string, unknown> = {
    contentTypeSource: source,
    contentConfidence: Number(j.confidence)
  }
  if (j.needsWrite) patch.mediaType = String(j.kind)
  const [rows] = await ShareFilm.update(patch, { where: { id: String(j.filmId), tmdbId: { [requireFromApp('sequelize').Op.lte]: 0 } } })
  if (rows > 0) {
    if (j.needsWrite) changed++
    else marked++
  } else {
    missing++
  }
}
console.log(`写库完成：类型变更 ${changed} / 仅标记 ${marked} / film 行缺失 ${missing}`)

// 终态分布核验
const films: any[] = await ShareFilm.findAll({
  where: { tmdbId: { [requireFromApp('sequelize').Op.lt]: 0 } },
  attributes: ['mediaType']
})
const dist = new Map<string, number>()
for (const f of films) {
  const m = (f as any).mediaType as string
  dist.set(m, (dist.get(m) ?? 0) + 1)
}
console.log('伪影片行终态分布：', [...dist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(' / '))
process.exit(0)
