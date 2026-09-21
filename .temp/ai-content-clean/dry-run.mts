/**
 * AI 资源类型清洗 dry-run 判定脚本（M2，.docs/09-20/AI资源类型清洗与多领域元数据匹配需求.md §3.2）
 *
 * 只读不写库：全量 share_film_map 边分层判定 → JSONL 判定清单 + md 汇总报告。
 *   层1 规则直读：film.tmdbId > 0 → kind = 现有 mediaType（TMDB 已确认），confidence=1.0
 *   层2 规则引擎：伪影片边（tmdbId≤0）→ 同 share 重跑 CodeReview extractWorks 按 title 相似度挂 kind；
 *        挂不上 → evidence.paths 扩展名启发式 + 标题关键词
 *   层3 LLM 兜底（--llm 启用）：规则置信 <0.7 的样本走 llmClient（§3.1 输出 schema），
 *        --llm-sample N 限制条数控成本
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   node_modules/.bin/tsx ../../../.temp/ai-content-clean/dry-run.mts                      # 全量规则层
 *   node_modules/.bin/tsx ../../../.temp/ai-content-clean/dry-run.mts --limit 50           # 试跑 50 share
 *   node_modules/.bin/tsx ../../../.temp/ai-content-clean/dry-run.mts --llm --llm-sample 100
 *   node_modules/.bin/tsx ../../../.temp/ai-content-clean/dry-run.mts --tag low-conf-retro --provider --only-low-conf
 *        # §5.5 低置信重判：规则低置信且方向明确的边走 googlebooks/RAWG 正命中提信，只输出低置信子集
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })
process.env.AI_REVIEW_PROVIDER = process.env.AI_REVIEW_PROVIDER || 'm3'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { extractWorks } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/CodeReview/works.js')

// ---- 参数 ----
const args = process.argv.slice(2)
const has = (k: string) => args.includes(k)
const numArg = (k: string, dflt: number) => {
  const i = args.indexOf(k)
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : dflt
}
const LIMIT = numArg('--limit', 0)
const USE_LLM = has('--llm')
const LLM_SAMPLE = numArg('--llm-sample', 50)
const CONF_THRESHOLD = 0.7
/** --provider：低置信且方向明确（book/comic/game）的边走领域 API 正命中提信（§5.5 低置信重判） */
const USE_PROVIDER = has('--provider')
/** --only-low-conf：只输出规则层低置信的边（rescue 目标集），apply 配合只写这一小撮 */
const ONLY_LOW_CONF = has('--only-low-conf')
/** --tag <后缀>：输出文件名后缀（如 --tag remote → judgments-<日期>-remote.jsonl），隔离不同库的判定结果 */
const TAG = (() => {
  const i = args.indexOf('--tag')
  return i >= 0 && args[i + 1] ? `-${args[i + 1]}` : ''
})()

const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })
const log = (...a: unknown[]) => console.log(`[${ts()}]`, ...a)

// ---- 层2 启发式（与 CodeReview/works.ts 同源扩展名口径）----
const EXT_RE: Array<[RegExp, string, number]> = [
  [/\.(mp4|mkv|avi|rmvb|rm|wmv|mpg|mpeg|flv|mov|m2ts|ts|webm|vob|iso)$/i, 'video', 0],
  [/\.(mp3|flac|wav|ape|aac|ogg|m4a|wma)$/i, 'audio', 0],
  [/\.(pdf|epub|mobi|azw3|azw|djvu|caj)$/i, 'ebook', 0],
  [/\.(exe|dmg|msi|pkg|apk|appimage|deb|rpm)$/i, 'software', 0],
  [/\.(docx?|pptx?|xlsx?|csv|chm)$/i, 'doc', 0],
  [/\.(jpg|jpeg|png|gif|webp|bmp)$/i, 'image', 0],
  [/\.(rar|zip|7z|tar|gz)$/i, 'archive', 0]
]
const COMIC_WORD = /漫画|畫|comic|manhua|manhwa|manga|汉化|漢化|条漫|单行本|画集/i
const COURSE_WORD = /课程|教程|网课|培训|第\s*\d{1,3}\s*讲/i
const SEASON_WORD = /(?:^|[^a-z0-9])s\d{1,2}e\d{1,3}(?![a-z0-9])|第\s*\d{1,3}\s*[集话話回]|season\s*\d+/i

/** 扩展名启发式：paths 文本 → { kind, confidence }；判不出返回 null */
function kindFromPaths(paths: string[], title: string): { kind: string; confidence: number; via: string } | null {
  const blob = `${title} ${paths.join(' ')}`
  const cnt: Record<string, number> = {}
  for (const [re, tag] of EXT_RE) {
    for (const p of paths) if (re.test(p)) cnt[tag] = (cnt[tag] ?? 0) + 1
  }
  const dominant = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]
  if (COMIC_WORD.test(title)) return { kind: 'comic', confidence: 0.85, via: 'title-comic-word' }
  if (COURSE_WORD.test(title)) return { kind: 'course', confidence: 0.8, via: 'title-course-word' }
  if (!dominant) return null
  const [tag, n] = dominant as [string, number]
  if (tag === 'ebook') return { kind: 'book', confidence: 0.8, via: `paths-${tag}x${n}` }
  if (tag === 'audio') return { kind: 'music', confidence: 0.75, via: `paths-${tag}x${n}` }
  if (tag === 'software') return { kind: 'software', confidence: 0.8, via: `paths-${tag}x${n}` }
  if (tag === 'image') return { kind: 'comic', confidence: n >= 5 ? 0.75 : 0.55, via: `paths-${tag}x${n}` }
  if (tag === 'video') return SEASON_WORD.test(blob) ? { kind: 'tv', confidence: 0.75, via: 'paths-video+season' } : { kind: 'movie', confidence: 0.65, via: 'paths-video' }
  return null
}

/** title 相似度（dice bigram）：extractWorks 结果挂边的相似度量 */
function dice(a: string, b: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/[\s._·\-—～~:：|【】\[\]()（）]/g, '')
  const x = norm(a)
  const y = norm(b)
  if (!x || !y) return 0
  if (x === y) return 1
  if (x.includes(y) || y.includes(x)) return 0.9
  const bigrams = (s: string) => {
    const set = new Set<string>()
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2))
    return set
  }
  const bx = bigrams(x)
  const by = bigrams(y)
  let inter = 0
  for (const g of bx) if (by.has(g)) inter++
  return (2 * inter) / (bx.size + by.size)
}

// ---- 层3 LLM 兜底 ----
const CONTENT_TYPES = ['movie', 'tv', 'book', 'comic', 'game', 'software', 'course', 'music', 'other']
const SUGGEST_APIS = ['tmdb', 'anilist', 'bangumi', 'googlebooks', 'rawg', 'none']

async function llmJudge(item: { title: string; shareTitle: string; paths: string[] }): Promise<Record<string, any> | null> {
  const { chat } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js')
  const system = `你是网盘资源内容鉴定专家。根据文件树证据路径与资源标题，判定该内容项的真实类型。
规则：
- 标题可能是引流文案，以文件树证据为准
- contentType 只能是：${CONTENT_TYPES.join('|')}
- suggestApi：影视 tmdb，动漫 anilist/bangumi，书籍/漫画 googlebooks，游戏 rawg，其他 none
只输出 JSON（不要围栏、不要解释）：
{"contentType":"...","cleanTitle":"清洗后的标准作品名","year":2024,"confidence":0.0,"suggestApi":"...","reason":"一句话依据（引用证据关键词）"}`
  const user = `资源标题：${item.shareTitle}
内容项标题：${item.title}
文件树证据路径（最多 10 条）：
${item.paths.slice(0, 10).join('\n')}`
  try {
    const { text } = await chat({ system, user, maxTokens: 1024 })
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    const j = JSON.parse(text.slice(start, end + 1))
    if (!CONTENT_TYPES.includes(j.contentType)) return null
    return {
      kind: j.contentType,
      confidence: typeof j.confidence === 'number' ? Math.min(1, Math.max(0, j.confidence)) : 0.5,
      via: `llm:${j.suggestApi && SUGGEST_APIS.includes(j.suggestApi) ? j.suggestApi : 'none'}`,
      cleanTitle: String(j.cleanTitle ?? item.title).slice(0, 200),
      year: Number.isFinite(Number(j.year)) && Number(j.year) > 1900 ? Number(j.year) : null,
      reason: String(j.reason ?? '').slice(0, 300)
    }
  } catch (e: any) {
    log(`  LLM 判定失败（${String(e?.message || e).slice(0, 80)}），该样本保留规则结果`)
    return null
  }
}

// ---- 主流程 ----
async function main() {
  const ShareFilm = db.models.ShareFilm
  const ShareFilmMap = db.models.ShareFilmMap
  const Share = db.models.Share
  if (!ShareFilm || !ShareFilmMap || !Share) throw new Error('模型未注册（db 未初始化）')

  // 拉全量边（只读 JOIN 字段）
  const attrs = ['id', 'shareId', 'filmId', 'isPrimary', 'evidence']
  const maps: any[] = await ShareFilmMap.findAll({ attributes: attrs })
  log(`全量边 ${maps.length} 条`)
  const filmIds = [...new Set(maps.map((m) => m.filmId))]
  const filmRows: any[] = []
  for (let i = 0; i < filmIds.length; i += 500) {
    const rows = await ShareFilm.findAll({
      where: { id: filmIds.slice(i, i + 500) },
      attributes: ['id', 'tmdbId', 'mediaType', 'title', 'source'],
      paranoid: false
    })
    filmRows.push(...rows)
  }
  const filmById = new Map(filmRows.map((f) => [f.id, f.get({ plain: true })]))

  // 涉及的 share（fileTree 用于规则引擎重提取）
  const shareIds = [...new Set(maps.map((m) => m.shareId))]
  log(`涉及 share ${shareIds.length} 个`)
  const shareById = new Map<string, any>()
  const shareScope = LIMIT ? shareIds.slice(0, LIMIT) : shareIds
  for (let i = 0; i < shareScope.length; i += 300) {
    const rows = await Share.findAll({
      where: { id: shareScope.slice(i, i + 300) },
      attributes: ['id', 'title', 'fileTree']
    })
    for (const r of rows) shareById.set(r.id, r.get({ plain: true }))
  }
  log(`已取 share 详情 ${shareById.size} 个${LIMIT ? `（--limit ${LIMIT} 生效）` : ''}`)

  // extractWorks 结果按 share 缓存（同 share 多边复用）
  const worksByShare = new Map<string, Array<{ title: string; kind: string; evidence: string }>>()
  const worksOf = (shareId: string) => {
    if (worksByShare.has(shareId)) return worksByShare.get(shareId)!
    const share = shareById.get(shareId)
    const tree = share?.fileTree?.tree ?? null
    const works = tree ? extractWorks(tree, String(share?.title ?? '')) : []
    const out = works.map((w) => ({ title: w.title, kind: w.kind, evidence: w.evidence }))
    worksByShare.set(shareId, out)
    return out
  }

  // 分层判定
  const judgments: Array<Record<string, unknown>> = []
  let llmUsed = 0
  let llmCandidates = 0
  for (const m of maps) {
    const film = filmById.get(m.filmId)
    if (!film) continue
    const share = shareById.get(m.shareId)
    const paths: string[] = Array.isArray(m.evidence?.paths) ? m.evidence.paths : []
    const base: Record<string, unknown> = {
      mapId: m.id,
      shareId: m.shareId,
      filmId: m.filmId,
      filmTitle: film.title,
      tmdbId: Number(film.tmdbId),
      currentMediaType: film.mediaType,
      isPrimary: Boolean(m.isPrimary)
    }

    // 层1 规则直读：正边 TMDB 已确认
    if (Number(film.tmdbId) > 0) {
      if (!ONLY_LOW_CONF) {
        judgments.push({ ...base, kind: film.mediaType, confidence: 1, via: 'rule-direct-tmdb', needsWrite: false })
      }
      continue
    }

    // 层2 规则引擎：伪影片边
    let judged: { kind: string; confidence: number; via: string; cleanTitle?: string; year?: number | null; reason?: string } | null = null
    const works = worksOf(m.shareId)
    let best: { w: any; score: number } | null = null
    for (const w of works) {
      const s = dice(w.title, String(film.title))
      if (!best || s > best.score) best = { w, score: s }
    }
    if (best && best.score >= 0.6 && best.w.kind !== 'other') {
      judged = { kind: best.w.kind, confidence: Math.min(0.95, 0.6 + best.score * 0.3), via: `extractWorks:dice=${best.score.toFixed(2)}` }
    }
    if (!judged) {
      judged = kindFromPaths(paths, String(film.title))
    }
    if (!judged) judged = { kind: 'other', confidence: 0.3, via: 'no-signal' }
    const ruleConf = judged.confidence

    // 层2.5 Provider 富化（§5.5 --provider）：规则方向明确（book/comic/game）但置信不足的边，
    // 走领域 API 正命中提信到 0.85。只做 kind 级判定（路径证据已含 epub/exe 等硬信号），
    // 不绑正外部 ID——volumeId/externalId 记录在 via 供审计，身份绑定留 M6。
    // 伪标题守卫：文件名型/超短标题（"86.png"）的 provider 命中是伪确认（0921 实测），不提信留 M5-4 剔除池。
    const junkTitle = /\.(png|jpe?g|gif|webp|zip|rar|7z|pdf|epub|mp4|mkv|exe)\s*$/i.test(String(film.title)) || String(film.title).trim().length < 5
    if (USE_PROVIDER && !junkTitle && ruleConf < CONF_THRESHOLD && ['book', 'comic', 'game'].includes(judged.kind)) {
      if (judged.kind === 'game') {
        try {
          const { gameProvider } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/gameProvider.js')
          const r = await gameProvider.search(String(film.title), 'game' as any, 1)
          const hit = r.results?.[0]
          if (hit) judged = { kind: 'game', confidence: 0.85, via: `provider-rawg:${hit.externalId}` }
        } catch {
          // provider 失败（网络/熔断）保留规则低置信结果
        }
        await new Promise((r) => setTimeout(r, 200))
      } else {
        try {
          const { searchBookMeta } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/googlebooksProvider.js')
          const hit = await searchBookMeta(String(film.title))
          if (hit) judged = { kind: judged.kind, confidence: 0.85, via: `provider-googlebooks:${hit.volumeId}` }
        } catch {
          // 同上
        }
        await new Promise((r) => setTimeout(r, 200))
      }
    }

    // 层3 LLM 兜底：规则置信不足
    if (judged.confidence < CONF_THRESHOLD) {
      llmCandidates++
      if (USE_LLM && llmUsed < LLM_SAMPLE) {
        llmUsed++
        const lj = await llmJudge({ title: String(film.title), shareTitle: String(share?.title ?? ''), paths })
        if (lj) judged = lj
        await new Promise((r) => setTimeout(r, 400))
      }
    }
    // --only-low-conf：只保留规则层低置信的边（被 Provider 提信的 + 仍低置信的）
    if (ONLY_LOW_CONF && ruleConf >= CONF_THRESHOLD) continue
    judgments.push({
      ...base,
      kind: judged.kind,
      confidence: Number(judged.confidence.toFixed(2)),
      via: judged.via,
      cleanTitle: judged.cleanTitle ?? null,
      llmReason: judged.reason ?? null,
      kindChanged: judged.kind !== film.mediaType,
      needsWrite: judged.kind !== film.mediaType
    })
  }

  // 报告输出
  const outDir = path.resolve(__dirname, 'report')
  fs.mkdirSync(outDir, { recursive: true })
  const day = new Date().toISOString().slice(0, 10)
  const jsonlPath = path.join(outDir, `content-type-judgments-${day}${TAG}.jsonl`)
  fs.writeFileSync(jsonlPath, judgments.map((j) => JSON.stringify(j)).join('\n'), 'utf-8')

  const dist = new Map<string, number>()
  const viaDist = new Map<string, number>()
  for (const j of judgments) {
    dist.set(String(j.kind), (dist.get(String(j.kind)) ?? 0) + 1)
    const via = String(j.via).split(':')[0]
    viaDist.set(via, (viaDist.get(via) ?? 0) + 1)
  }
  const changed = judgments.filter((j) => j.needsWrite)
  const lowConf = judgments.filter((j) => Number(j.confidence) < CONF_THRESHOLD)
  const lines: string[] = [
    `# AI 资源类型清洗 dry-run 判定报告（${day}）`,
    '',
    `- 边总数：${judgments.length}（正边 ${judgments.length - judgments.filter((j) => Number(j.tmdbId) <= 0).length} / 伪影片边 ${judgments.filter((j) => Number(j.tmdbId) <= 0).length}）`,
    `- 涉及 share：${shareById.size}${LIMIT ? `（--limit ${LIMIT}）` : ''}`,
    `- LLM 兜底：${USE_LLM ? `启用（实际 ${llmUsed} / 候选 ${llmCandidates}）` : `未启用（候选 ${llmCandidates} 条置信<${CONF_THRESHOLD}，加 --llm --llm-sample N 启用）`}`,
    '',
    '## 判定类型分布',
    '',
    '| kind | 条数 | 占比 |',
    '|---|---|---|',
    ...[...dist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} | ${((v / judgments.length) * 100).toFixed(1)}% |`),
    '',
    '## 判定途径分布',
    '',
    ...[...viaDist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`),
    '',
    `## 需写库变更（kind 与现有 mediaType 不同）：${changed.length} 条`,
    '',
    ...changed.slice(0, 20).map((j: any) => `- [${j.currentMediaType} → ${j.kind}] ${String(j.filmTitle).slice(0, 40)}（${j.via}，conf=${j.confidence}）`),
    '',
    `## 低置信样本（<${CONF_THRESHOLD}，人工抽检重点）：${lowConf.length} 条`,
    '',
    ...lowConf.slice(0, 15).map((j: any) => `- ${String(j.filmTitle).slice(0, 40)}（${j.via}，conf=${j.confidence}）`),
    '',
    `> 明细：${path.basename(jsonlPath)}`
  ]
  const mdPath = path.join(outDir, `summary-${day}${TAG}.md`)
  fs.writeFileSync(mdPath, lines.join('\n'), 'utf-8')
  log(`判定完成：${judgments.length} 条 → ${jsonlPath}`)
  log(`汇总报告 → ${mdPath}`)
  log(`类型分布：${[...dist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(' / ')}`)
}

main().catch((e) => {
  console.error('[dry-run] 失败：', e?.message || e)
  process.exit(1)
})
