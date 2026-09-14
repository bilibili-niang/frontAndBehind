/**
 * AI 资源审查主脚本 —— 按 .docs/09-14/AI资源审查需求.md 实现
 *
 * 形态：本地临时脚本（公司内网运行，不在服务器跑）；LLM = 内网 LiteLLM 网关 MiniMax-M3
 * 动作：读线上库 share → 三项审查（分类/匹配/违法）→ 结果写回 share 三列 + 本地 jsonl 日志
 *
 * 安全默认：默认带自动处置（用户拍板 2026-09-14：下架/改分类）；--no-apply 才是只标记
 * 断点续跑：默认跳过 aiReviewStatus 已有的行；--all 强制全量重审
 * 幂等建列：启动时 describeTable，share 缺 aiReviewStatus/aiReviewResult/aiReviewedAt 则动态补列
 *   （不改动项目模型定义；Sequelize sync alter 不删列，已注册表上的手工列安全）
 *
 * 运行（公司内网）：
 *   cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-ai-review/review.mts [选项]
 *   选项：--limit N（默认 50，0=不限）/ --ids id1,id2 / --no-apply（只标记不处置）/ --all（重审全部）/ --interval ms
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

// ---- 位置自适应（与 .temp/tmdb-foreign-movie-demo/ingest-batch.mts 同款）----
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
  throw new Error(`找不到 crossPlatformBackend 根（脚本目录 ${scriptDir}）`)
}
const APP_ROOT = findAppRoot()
const requireApp = createRequire(resolve(APP_ROOT, 'package.json'))
requireApp('dotenv').config({ path: resolve(APP_ROOT, '.env') })
const fileUrl = (rel: string) => {
  const m = rel.match(/crossPlatformBackend\/(src\/.+)$/)
  return pathToFileURL(resolve(APP_ROOT, m ? m[1] : rel))
}

// ---- CLI 参数 ----
const argv = process.argv.slice(2)
const argOf = (name: string): string | undefined => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}
const hasFlag = (name: string) => argv.includes(name)
const LIMIT = Math.max(0, Number(argOf('--limit') ?? 50)) // 0 = 不限
const IDS = argOf('--ids')?.split(',').map((s) => s.trim()).filter(Boolean) ?? null
/** 用户拍板（2026-09-14）：AI 审查就是来处置的，--apply 为默认；--no-apply 才是只标记 */
const APPLY = !hasFlag('--no-apply')
const RERUN_ALL = hasFlag('--all')
const RANDOM = hasFlag('--random') // 随机抽样（ORDER BY RAND()），用于验收采样
const INTERVAL_MS = Math.max(0, Number(argOf('--interval') ?? 1000))

/** 审查过的 id 固定清单（本地断点，与库内 aiReviewStatus 双保险）；格式：每行 `<id> <状态>` */
const REVIEWED_FILE = resolve(dirname(fileURLToPath(import.meta.url)), 'reviewed-ids.txt')

// ---- 处置阈值（置信度，需求文档 §3/§8）----
const TH_LEGAL_OFFLINE = 0.85 // 高置信违法 → offline_illegal（--apply 时下架）
const TH_UNBIND = 0.85 // 高置信误匹配 → unbound（仅标记；AI 永不写 tmdbMeta，修正走人工重绑）
const TH_CATEGORY = 0.8 // 高置信分类 → （--apply 时改 categoryId）

/**
 * 内容黑名单（用户拍板 2026-09-14：内衣秀/比基尼模特等擦边内容一律下架，不依赖 AI 判级）
 * 命中范围：分享标题 + 文件树全文；命中即 offline_illegal，跳过 LLM 直接处置
 */
const CONTENT_BLOCKLIST = ['内衣秀', '比基尼模特', '比基尼大赛', '大尺度写真']
function hitBlocklist(text: string): string[] {
  return CONTENT_BLOCKLIST.filter((k) => text.includes(k))
}

const { chat, pingGateway, LlmFatalError, REVIEW_MODEL } = await import(new URL('./llmClient.mts', import.meta.url).href)
const { buildSystemPrompt, buildUserPrompt, parseReviewOutput } = await import(
  new URL('./prompts.mts', import.meta.url).href
)

const db = (await import(fileUrl('../../backend/apps/crossPlatformBackend/src/config/db.ts'))).default
const Share = db.models.Share
const ShareCategory = db.models.ShareCategory
if (!Share || !ShareCategory) throw new Error('db.models 中未找到 Share / ShareCategory（模型注册异常）')

/** TMDB 富化：works 逐作品换取完整 TMDB 元数据（字段对齐 tmdbMeta/TmdbMetaColumn），保留识别上下文 */
const { tmdbMetaService } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts')
)
const TMDB_ENRICH_GAP_MS = 300

/** TMDB 未命中项：完整字段结构 + notFound 标记（与 tmdbMeta 的 notFound 语义一致） */
function notFoundWork(w: Record<string, any>): Record<string, any> {
  return {
    tmdbId: 0,
    source: 'tmdb',
    mediaType: ['movie', 'tv', 'game'].includes(w.kind) ? w.kind : 'movie',
    title: w.title,
    originalTitle: null,
    releaseDate: null,
    year: null,
    posterPath: null,
    backdropPath: null,
    overview: '',
    voteAverage: null,
    genres: [],
    notFound: true,
    retrievedAt: new Date().toISOString(),
    aiTitle: w.title,
    evidence: w.evidence ?? null,
    sizeHint: w.sizeHint ?? null,
    seasonNumber: w.seasonNumber ?? null,
    seasons: w.seasons ?? null,
    episodes: w.episodes ?? null
  }
}

/** TMDB detail 附带取主演与关键词（movie: keywords.keywords / tv: keywords.results）；tmdbId 级缓存避免重复请求 */
const creditsCache = new Map<number, { actors: string[]; tags: string[] }>()
async function fetchCreditsAndTags(mediaType: string, tmdbId: number): Promise<{ actors: string[]; tags: string[] }> {
  if (!['movie', 'tv'].includes(mediaType) || !tmdbId) return { actors: [], tags: [] }
  if (creditsCache.has(tmdbId)) return creditsCache.get(tmdbId)!
  let out = { actors: [] as string[], tags: [] as string[] }
  try {
    const d: any = await tmdbMetaService.tmdbGet(`/3/${mediaType}/${tmdbId}`, {
      language: 'zh-CN',
      append_to_response: 'credits,keywords'
    })
    const actors: string[] = (d?.credits?.cast ?? []).slice(0, 4).map((c: any) => c?.name).filter(Boolean)
    const kw: any[] = d?.keywords?.keywords ?? d?.keywords?.results ?? []
    const tags: string[] = kw.slice(0, 6).map((k: any) => k?.name).filter(Boolean)
    out = { actors, tags }
  } catch {
    /* 保持空 */
  }
  creditsCache.set(tmdbId, out)
  return out
}

/** 季级 TMDB 元数据：/3/tv/{tvId}/season/{n}，季有独立的海报/简介/集数/上映日期 */
async function fetchSeasonDetail(tvId: number, seasonNumber: number): Promise<any | null> {
  try {
    const d: any = await tmdbMetaService.tmdbGet(`/3/tv/${tvId}/season/${seasonNumber}`, { language: 'zh-CN' })
    if (!d || d.success === false) return null
    return d
  } catch {
    return null
  }
}

async function enrichWorks(result: Record<string, any>): Promise<void> {
  if (!Array.isArray(result.works) || result.works.length === 0) return
  const enriched: Record<string, any>[] = []
  // 与 works 平级的聚合搜索关键词：全作品主演 + TMDB 关键词 + 作品名，去重
  const actorSet = new Set<string>()
  const tagSet = new Set<string>()
  for (const w of result.works) {
    try {
      // cleanTitle 只剥「｜尾巴」与分辨率噪声、不剥年份括号；AI title 带的「 (2017)」后缀
      // 会显著拉低 TMDB search 命中率（实测带年份 4/5 未命中，剥掉后命中），故先剥再查。
      // 尾部「(美版)」「(未删减)」等短注释括号同样干扰搜索（ER 实测遗留 bug），连同年份括号
      // 迭代剥净（「名 (2017)(美版)」两段都剥）；只剥尾部 ≤12 字注释，防误伤正常副标题
      let queryTitle = w.title
      for (;;) {
        const next = queryTitle
          .replace(/[（(]\s*(?:19|20)\d{2}\s*[)）]\s*$/, '')
          .replace(/[（(]\s*[^（）()]{1,12}\s*[)）]\s*$/, '')
          .trim()
        if (!next || next === queryTitle) break
        queryTitle = next
      }
      queryTitle = queryTitle.trim() || w.title
      // 剧集季项的 title 带季尾缀（「哥谭 第四季」），整串去搜剧必失败（实测 tmdbId=0），
      // 剥掉季尾缀拿剧名搜到剧，再用 seasonNumber 走季接口
      if (w.seasonNumber) {
        queryTitle =
          queryTitle
            .replace(/[（(【\[]?\s*(?:第\s*[一二三四五六七八九十百0-9]+\s*季|season\s*\d+|s\d{1,2})\s*[)）\]】]?\s*$/i, '')
            .trim() || queryTitle
        // 再剥「：副标题」（如「鬼灭之刃：无限城篇 第一章」→「鬼灭之刃」）：副标题是季/篇章名，
        // 拿它搜剧会错配到同名剧场版（实测鬼灭 5 个季项全错绑到无限城篇剧场版）
        const colonIdx = queryTitle.search(/[：:]/)
        if (colonIdx > 1) queryTitle = queryTitle.slice(0, colonIdx).trim()
      }
      const meta0: any = await tmdbMetaService.enrichByTitle(queryTitle)
      let meta = meta0
      // 季项两级降级：篇章名干扰会搜不到剧（实测「鬼灭之刃 第二季 无限列车篇」0 命中）——
      // 先剥季词重搜，仍失败取首个空格前词（剧名主干）重搜
      if ((!meta || meta.tmdbId === 0) && w.seasonNumber) {
        const stripped = queryTitle
          .replace(/第\s*[一二三四五六七八九十百0-9]+\s*季/gi, ' ')
          .replace(/season\s*\d+/gi, ' ')
          .replace(/\s{2,}/g, ' ')
          .trim()
        if (stripped && stripped !== queryTitle) meta = await tmdbMetaService.enrichByTitle(stripped)
        if ((!meta || meta.tmdbId === 0) && queryTitle.includes(' ')) {
          const head = queryTitle.split(/\s+/)[0]
          if (head.length >= 2 && head !== queryTitle) meta = await tmdbMetaService.enrichByTitle(head)
        }
      }
      if (meta && meta.tmdbId > 0) {
        const { actors, tags } = await fetchCreditsAndTags(meta.mediaType, meta.tmdbId)
        actors.forEach((a) => actorSet.add(a))
        tags.forEach((t) => tagSet.add(t))
        tagSet.add(meta.title)
        if (meta.mediaType === 'tv' && w.seasonNumber) {
          // 剧集季级富化：works 粒度=季，用季接口拿独立海报/简介/集数/上映日期
          const sd: any = await fetchSeasonDetail(meta.tmdbId, w.seasonNumber)
          const seasonName = sd?.name ? `${meta.title} ${sd.name}`.trim() : `${meta.title} 第${w.seasonNumber}季`
          enriched.push({
            ...meta,
            title: seasonName,
            posterPath: sd?.poster_path || meta.posterPath,
            overview: sd?.overview || meta.overview,
            voteAverage: sd?.vote_average ?? meta.voteAverage,
            releaseDate: sd?.air_date ?? meta.releaseDate,
            year: sd?.air_date ? Number(String(sd.air_date).slice(0, 4)) : meta.year,
            episodesCount: Array.isArray(sd?.episodes) ? sd.episodes.length : null,
            seasonNumber: w.seasonNumber,
            aiTitle: w.title,
            evidence: w.evidence ?? null,
            sizeHint: w.sizeHint ?? null,
            seasons: w.seasons ?? null,
            episodes: w.episodes ?? null
          })
        } else {
          // 电影/非剧集：作品级完整元数据 + 识别上下文
          enriched.push({
            ...meta,
            aiTitle: w.title,
            evidence: w.evidence ?? null,
            sizeHint: w.sizeHint ?? null,
            seasonNumber: w.seasonNumber ?? null,
            seasons: w.seasons ?? null,
            episodes: w.episodes ?? null
          })
        }
      } else {
        enriched.push(notFoundWork(w))
      }
    } catch {
      enriched.push(notFoundWork(w))
    }
    await new Promise((r) => setTimeout(r, TMDB_ENRICH_GAP_MS))
  }
  // 去重：作品级按 tmdbId、季级按 tmdbId+seasonNumber；未命中项（tmdbId=0）不去重，保留给人工核
  const seenKeys = new Set<string>()
  result.works = enriched.filter((w) => {
    if (w.tmdbId > 0) {
      const key = `${w.tmdbId}#${w.seasonNumber ?? 0}`
      if (seenKeys.has(key)) return false
      seenKeys.add(key)
    }
    return true
  })
  result.worksCount = result.works.length
  // 与 works 平级的搜索关键词聚合字段（主演 / TMDB 关键词 + 作品名）
  result.keywords = { actors: [...actorSet].slice(0, 30), tags: [...tagSet].slice(0, 30) }
}

const scriptDir = dirname(fileURLToPath(import.meta.url))
const LOG_PATH = resolve(scriptDir, `review-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jsonl`)
const logStream = fs.createWriteStream(LOG_PATH, { flags: 'a' })
const logLine = (obj: Record<string, unknown>) => logStream.write(JSON.stringify(obj) + '\n')
const HEARTBEAT_PATH = resolve(scriptDir, '.heartbeat')
const writeHeartbeat = (label: string) => fs.writeFileSync(HEARTBEAT_PATH, `${Date.now()}\t${label}\n`)
// 保活心跳（外部监控用）：每 10 秒刷新一次，文件存在 = 进程活着
setInterval(() => writeHeartbeat('running'), 10_000)

// ---- 信号 / 异常兜底（被强杀时也要留痕）----
let shuttingDown = false
const onSignal = (signal: string) => {
  if (shuttingDown) { console.error(`[signal] 重复 ${signal}，强制退出`); process.exit(1) }
  shuttingDown = true
  const msg = `[signal] 收到 ${signal}，当前进度已落盘，等待本处理完…`
  console.error(msg)
  logLine({ outcome: 'signal', signal, at: new Date().toISOString() })
  writeHeartbeat(`signal:${signal}`)
}
process.on('SIGINT', () => onSignal('SIGINT'))
process.on('SIGTERM', () => onSignal('SIGTERM'))
process.on('unhandledRejection', (e) => {
  console.error('[unhandledRejection]', e)
  logLine({ outcome: 'unhandledRejection', error: String((e as any)?.message || e), at: new Date().toISOString() })
  writeHeartbeat('unhandledRejection')
})
process.on('uncaughtException', (e) => {
  console.error('[uncaughtException]', e)
  logLine({ outcome: 'uncaughtException', error: String((e as any)?.message || e), at: new Date().toISOString() })
  writeHeartbeat('uncaughtException')
})

// ---- 1. share 表补列（幂等）----
async function ensureColumns(): Promise<void> {
  const { DataTypes } = requireApp('sequelize')
  const qi = db.getQueryInterface()
  const desc = (await qi.describeTable('share')) as Record<string, unknown>
  const wanted: Array<{ name: string; type: any }> = [
    { name: 'aiReviewStatus', type: DataTypes.STRING(32) },
    { name: 'aiReviewResult', type: DataTypes.JSON },
    { name: 'aiReviewedAt', type: DataTypes.DATE }
  ]
  for (const w of wanted) {
    if (!desc[w.name]) {
      console.log(`[schema] share 表补列 ${w.name}`)
      await qi.addColumn('share', w.name, { type: w.type, allowNull: true })
    }
  }
}

// ---- 2. fileTree 采样：目录全量 + 行数上限 ----
/**
 * DFS 顺序采样，但保证「每目录同级子项保底覆盖」：任何被展开的目录，其直接子项
 * 要么全部列出、要么列满剩余预算并显式标记缺口（不会像纯 DFS 截断那样把排后的
 * 顶级目录整棵吞掉，导致 AI 漏判半个资源）；同级列全后预算富余才继续下钻。
 */
function sampleTree(tree: any, maxLines = 200): string {
  if (!tree) return '(无文件树)'
  const lines: string[] = []
  let truncated = false
  const labelOf = (n: any) => (n.type === 'dir' ? `${n.name}/` : String(n?.name ?? ''))
  const walkChildren = (children: any[], prefix: string, depth: number) => {
    if (lines.length >= maxLines) {
      truncated = true
      return
    }
    if (children.length > maxLines - lines.length) {
      // 预算列不全同级子项：能列多少列多少 + 缺口标记（子项数量对 AI 判断仍有价值）
      const fits = Math.max(0, maxLines - lines.length - 1)
      for (const c of children.slice(0, fits)) lines.push(prefix + labelOf(c))
      lines.push(`${prefix}...(同级还有 ${children.length - fits} 项未列出)`)
      truncated = true
      return
    }
    for (const c of children) lines.push(prefix + labelOf(c))
    if (depth + 1 >= 8) {
      truncated = true
      return
    }
    // 同级已列全，预算富余才下钻子目录（展开一个目录至少要有 2 行余量，否则留给标记）
    for (const c of children) {
      if (c.type === 'dir' && Array.isArray(c.children) && c.children.length > 0) {
        if (maxLines - lines.length <= 2) {
          truncated = true
          break
        }
        walkChildren(c.children, `${prefix}  `, depth + 1)
      }
    }
  }
  lines.push(labelOf(tree))
  if (Array.isArray(tree.children) && tree.children.length > 0) walkChildren(tree.children, '', 0)
  if (truncated) lines.push('...(文件树过大，已采样截断；未列出的部分不代表不存在)')
  return lines.join('\n')
}

// ---- 3. 结论 → 状态机映射（优先级：违法 > 误匹配 > 待人工 > 通过）----
function mapStatus(r: Record<string, any>, manualMatch: boolean): string {
  if (r.legal === 'illegal' && r.legalConfidence >= TH_LEGAL_OFFLINE) return 'offline_illegal'
  if (r.match === 'mismatch' && r.matchConfidence >= TH_UNBIND && !manualMatch) return 'unbound'
  if (r.match === 'mismatch' || r.match === 'uncertain' || r.legal === 'suspicious') return 'suspicious'
  return 'passed'
}

async function main() {
  console.log('='.repeat(60))
  console.log(`[start] AI 资源审查  provider/model=${process.env.AI_REVIEW_PROVIDER || 'auto'}/${REVIEW_MODEL}  apply=${APPLY}  limit=${LIMIT || '∞'}`)
  writeHeartbeat('starting')

  // 探活：代理 → 网关 → 模型 全链路（内网/代理不可达时立刻失败，不产生脏数据）
  console.log('[probe] 探活 LLM 网关…')
  await pingGateway()
  console.log('[probe] 网关 OK')

  await ensureColumns()

  const categories = (await ShareCategory.findAll({ attributes: ['id', 'slug', 'name'] })).map((c: any) => c.toJSON())
  if (categories.length === 0) throw new Error('shareCategory 表为空，无法注入分类枚举')
  const catIdBySlug = new Map(categories.map((c: any) => [c.slug, c.id]))
  console.log(`[enum] 分类枚举 ${categories.length} 个：${categories.map((c: any) => c.slug).join(',')}`)

  // ---- 候选集：默认上架中 + 未审；--ids 指定；--all 含已审 ----
  const where: Record<string, unknown> = { status: 0 }
  if (IDS) {
    where.id = IDS
  } else if (!RERUN_ALL) {
    where.aiReviewStatus = null
  }
  const findOpts: Record<string, unknown> = { where, order: RANDOM ? [db.literal('RAND()')] : [['createdAt', 'DESC']] }
  if (LIMIT > 0) findOpts.limit = LIMIT
  let rows: any[] = await Share.findAll(findOpts as any)

  // 本地断点过滤：reviewed-ids.txt 中已有的 id 跳过（--ids 点名 / --all 强制重审时不过滤）
  if (!IDS && !RERUN_ALL && fs.existsSync(REVIEWED_FILE)) {
    const reviewed = new Set(
      fs
        .readFileSync(REVIEWED_FILE, 'utf8')
        .split('\n')
        .map((l) => l.trim().split(/\s+/)[0])
        .filter(Boolean)
    )
    const before = rows.length
    rows = rows.filter((r: any) => !reviewed.has(r.id))
    if (before !== rows.length) console.log(`[resume] 本地清单已审 ${before - rows.length} 条，跳过`)
  }
  console.log(`[plan] 待审 ${rows.length} 条${IDS ? '（指定 id）' : RERUN_ALL ? '（--all 重审）' : '（未审集合）'}`)
  if (rows.length === 0) {
    console.log('[done] 无待审条目')
    return
  }

  const systemPrompt = buildSystemPrompt(categories)
  const stats: Record<string, number> = {}
  const applied: Record<string, number> = {}
  let totalTokensIn = 0
  let totalTokensOut = 0

  for (let i = 0; i < rows.length; i++) {
    if (shuttingDown) {
      console.log('[shutdown] 收到终止信号，跳出主循环（进度已保存）')
      break
    }
    const row = rows[i]
    const share = row.toJSON()
    const shortTitle = (share.title || '').slice(0, 40)
    try {
      const tree = share.fileTree?.tree ?? null
      if (!tree) {
        stats['no_tree'] = (stats['no_tree'] || 0) + 1
        fs.appendFileSync(REVIEWED_FILE, `${share.id} no_tree\n`)
        logLine({ shareId: share.id, title: share.title, outcome: 'no_tree', at: new Date().toISOString() })
        console.log(`[${i + 1}/${rows.length}] ⏭ 无文件树，跳过：${shortTitle}`)
        continue
      }

      // 内容黑名单预检：命中即 offline_illegal（跳过 LLM，确定性处置）
      const treeTextPre = sampleTree(tree)
      const blockHits = hitBlocklist(`${share.title || ''}\n${treeTextPre}`)
      if (blockHits.length > 0) {
        const result: Record<string, any> = {
          legal: 'illegal',
          legalConfidence: 1,
          legalCategory: 'porn',
          legalEvidence: [`命中内容黑名单关键字: ${blockHits.join('、')}`],
          blocklist: blockHits,
          works: [],
          keywords: { actors: [], tags: [] },
          worksCount: 0
        }
        const update: Record<string, unknown> = {
          aiReviewStatus: 'offline_illegal',
          aiReviewResult: result,
          aiReviewedAt: new Date()
        }
        if (APPLY) update.status = 1
        await Share.update(update, { where: { id: share.id } })
        fs.appendFileSync(REVIEWED_FILE, `${share.id} offline_illegal\n`)
        stats['offline_illegal'] = (stats['offline_illegal'] || 0) + 1
        if (APPLY) applied['offline'] = (applied['offline'] || 0) + 1
        logLine({ shareId: share.id, title: share.title, status: 'offline_illegal', blocklist: blockHits, apply: APPLY, at: new Date().toISOString() })
        console.log(`[${i + 1}/${rows.length}] ⛔ 黑名单下架（${blockHits.join('、')}）：${shortTitle}`)
        continue
      }

      const userPrompt = buildUserPrompt({
        title: share.title || '',
        platform: share.platform || '',
        tmdbMeta: share.tmdbMeta
          ? {
              title: share.tmdbMeta.title,
              originalTitle: share.tmdbMeta.originalTitle ?? null,
              mediaType: share.tmdbMeta.mediaType,
              year: share.tmdbMeta.year ?? null
            }
          : null,
        treeText: sampleTree(tree),
        categories
      })

      const started = Date.now()
      let { text: raw, usage } = await chat({ system: systemPrompt, user: userPrompt })
      let result: Record<string, any>
      try {
        result = parseReviewOutput(raw)
      } catch {
        // 解析失败：整条重试一次（LLM 偶发不守格式）
        const retry = await chat({ system: systemPrompt, user: userPrompt + '\n\n（再次强调：只输出一个 JSON 对象，不要任何解释或围栏）' })
        raw = retry.text
        usage = retry.usage
        result = parseReviewOutput(raw)
      }

      const st = mapStatus(result, Boolean(share.tmdbMeta?.manualMatched || share.manualMatch))
      // 合集（works>1）逐作品 TMDB 富化：识别名 → tmdbId/年份/海报，结果一并落 aiReviewResult
      await enrichWorks(result)
      // ⚠️ AI 永不写 tmdbMeta：服务器爬取管线正在持续写入该字段，AI 只读它做比对；
      // unbound（绑错）仅标记，修正走人工 MetaMatchService 重绑链路
      const update: Record<string, unknown> = {
        aiReviewStatus: st,
        aiReviewResult: result,
        aiReviewedAt: new Date()
      }
      if (APPLY) {
        if (st === 'offline_illegal') update.status = 1
        if (result.category !== 'other' && result.categoryConfidence >= TH_CATEGORY && catIdBySlug.has(result.category)) {
          update.categoryId = catIdBySlug.get(result.category)
        }
      }
      await Share.update(update, { where: { id: share.id } })
      fs.appendFileSync(REVIEWED_FILE, `${share.id} ${st}\n`)

      stats[st] = (stats[st] || 0) + 1
      if (APPLY && typeof update.categoryId === 'string') applied['re_category'] = (applied['re_category'] || 0) + 1
      logLine({
        shareId: share.id,
        title: share.title,
        platform: share.platform,
        status: st,
        apply: APPLY,
        result,
        usage,
        ms: Date.now() - started,
        at: new Date().toISOString()
      })
      const brief = `cat=${result.category}(${result.categoryConfidence}) match=${result.match}(${result.matchConfidence}) legal=${result.legal}(${result.legalConfidence}) works=${result.worksCount}`
      console.log(`[${i + 1}/${rows.length}] ${st.padEnd(16)} ${shortTitle}  ${brief}`)
    } catch (e: any) {
      if (e instanceof LlmFatalError) {
        console.error(`[abort] 不可恢复的 LLM 错误，熔断停止：${e.message}`)
        logLine({ shareId: share.id, title: share.title, outcome: 'fatal', error: e.message, at: new Date().toISOString() })
        break
      }
      stats['failed'] = (stats['failed'] || 0) + 1
      await Share.update({ aiReviewStatus: 'failed', aiReviewedAt: new Date() }, { where: { id: share.id } })
      logLine({ shareId: share.id, title: share.title, outcome: 'failed', error: String(e?.message || e), at: new Date().toISOString() })
      console.error(`[${i + 1}/${rows.length}] ✗ failed：${shortTitle}  ${String(e?.message || e).slice(0, 120)}`)
    }
    if (i < rows.length - 1 && INTERVAL_MS > 0) await new Promise((r) => setTimeout(r, INTERVAL_MS))
    writeHeartbeat(`progress:${i + 1}/${rows.length}`)
  }

  logStream.end()
  writeHeartbeat('done')
  console.log('='.repeat(60))
  console.log(`[summary] 状态分布：${JSON.stringify(stats)}`)
  if (APPLY) console.log(`[summary] 处置动作：${JSON.stringify(applied)}`)
  console.log(`[summary] 明细日志：${LOG_PATH}`)
  console.log(`[next] 违法/suspicious/unbound 清单可查：aiReviewStatus IN ('offline_illegal','suspicious','unbound')`)
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('[fatal]', e)
    process.exit(1)
  })
