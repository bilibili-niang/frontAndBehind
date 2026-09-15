/**
 * AI 资源审查服务
 *
 * 来源：.temp/share-ai-review/（2026-09-14 本地脚本服务端化，需求「逻辑耦合进项目 + 定时任务启动」）
 * 需求：.docs/09-14/AI资源审查需求.md
 *
 * 职责：批量读取上架中未审资源 → 内容黑名单预检 → LLM 三项审查 + 作品清单识别
 *       → works 逐作品 TMDB 富化 → 写回 share 表 aiReview* 三列
 *
 * 字段写入边界（用户拍板 2026-09-14）：
 *   - 只写 aiReviewStatus / aiReviewResult / aiReviewedAt 三列
 *   - apply 时额外只允许动 status（高置信违法下架）与 categoryId（高置信分类修正）
 *   - tmdbMeta 永不写——服务器爬取管线正在持续写该字段，AI 只读它做匹配比对（写入字段完全不相交）
 *   - unbound（绑错）仅标记，修正走人工 MetaMatchService 重绑
 *
 * 断点续跑：候选集固定为 status=0 且 aiReviewStatus IS NULL，审过的行天然排除
 */
import { randomUUID } from 'node:crypto'
import { info as logInfo, error as logError } from '@/config/log4j'
import { realtimeEventBus } from '@/realtime/eventBus'
import db from '@/config/db'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import { chat, pingGateway, LlmFatalError, LlmContentRejectedError } from './llmClient'
import { buildSystemPrompt, buildUserPrompt, parseReviewOutput } from './prompts'
import { verifyPanLink } from '../LinkCheck/panLinkChecker'
import { buildFileTreeColumn } from '../LinkCheck/fileTreeColumn'
import {
  computeTreeBytes,
  renderTreeWithSizes,
  buildTinyTreeJudgePrompt,
  parseTinyTreeVerdict,
  decideTinyTreeAction,
  TINY_TREE_THRESHOLD_BYTES,
  summarizeTreeStructure,
  buildSanitizedReviewPrompt,
  parseSanitizedVerdict
} from './tinyTree'
import type { FileTreeColumn, FileTreeNode } from '@/schema/share/Share'

// ---- 处置阈值（置信度，需求文档 §3/§8）----
const TH_LEGAL_OFFLINE = 0.85 // 高置信违法 → offline_illegal（apply 时下架）
const TH_UNBIND = 0.85 // 高置信误匹配 → unbound（仅标记；AI 永不写 tmdbMeta）
const TH_CATEGORY = 0.8 // 高置信分类 → （apply 时改 categoryId）

/**
 * 内容黑名单（用户拍板 2026-09-14：内衣秀/比基尼模特等擦边内容一律下架，不依赖 AI 判级）
 * 命中范围：分享标题 + 文件树全文；命中即 offline_illegal，跳过 LLM 直接处置
 */
const CONTENT_BLOCKLIST = ['内衣秀', '比基尼模特', '比基尼大赛', '大尺度写真']

export interface RunBatchOptions {
  /** 单次最多审多少条；0 = 不限（默认 50） */
  limit?: number
  /** 自动处置（下架/分类修正），默认 true */
  apply?: boolean
  /** 条间隔毫秒（对 LLM 网关限速），默认 300（m3 内网免费模型，实测 300ms 无压力；stepfun 外网可手动调大） */
  intervalMs?: number
  /** 指定 share id 定向审查（含已审行强制重审）；缺省按「上架中 + 未审」候选集 */
  ids?: string[]
  /**
   * 并发路数（2026-09-15 用户需求），默认 1 = 串行。
   * 瓶颈在 LLM 网关 RTT（每条等一个完整对话往返），N 路并发 ≈ 吞吐 ×N；
   * m3 内网免费网关实测 4 路安全，过高怕网关堆积 5xx。熔断全池共享：任一路触发即停止派发新行。
   */
  concurrency?: number
}

export interface ReviewSummary {
  runId: string
  total: number
  /** 状态分布：passed/offline_illegal/unbound/suspicious/no_tree/failed */
  stats: Record<string, number>
  /** 处置动作计数：offline/re_category */
  applied: Record<string, number>
  /** LLM 熔断中止（额度/权限类不可恢复错误） */
  aborted: boolean
}

// ---- fileTree 采样：目录全量 + 行数上限 ----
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

function hitBlocklist(text: string): string[] {
  return CONTENT_BLOCKLIST.filter((k) => text.includes(k))
}

// ---- 结论 → 状态机映射（优先级：违法 > 误匹配 > 待人工 > 通过）----
function mapStatus(r: Record<string, any>, manualMatch: boolean): string {
  if (r.legal === 'illegal' && r.legalConfidence >= TH_LEGAL_OFFLINE) return 'offline_illegal'
  if (r.match === 'mismatch' && r.matchConfidence >= TH_UNBIND && !manualMatch) return 'unbound'
  if (r.match === 'mismatch' || r.match === 'uncertain' || r.legal === 'suspicious') return 'suspicious'
  return 'passed'
}

// ---- works TMDB 富化 ----

/** TMDB 富化间隔（防外网限速） */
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

class AiReviewService {
  /** 进程内单任务锁：防止两个触发源（定时/手动）并发挤占 LLM 配额 */
  private running = false

  isRunning(): boolean {
    return this.running
  }

  /** 连通性预检（LLM 全链路）；不可达时返回原因 */
  async preCheck(): Promise<{ ok: boolean; reason?: string }> {
    try {
      await pingGateway()
      return { ok: true }
    } catch (e: any) {
      return { ok: false, reason: String(e?.message || e) }
    }
  }

  /**
   * 小树复检（2026-09-15 用户需求）
   * 树总大小 <10M 疑似当初探测不完整：重探测（与文件树刷新服务同源原子链，只写 fileTree 列）
   * → 新树仍 <10M → AI 判定「是否全部空文件/无效文件」→ 高置信且 apply → Share 模型删除（软删可恢复）。
   * @returns tree 供后续审查用的树（未触发=原树 / 重探测更新=新树）；deleted=true 表示本方法已完成处置
   */
  private async recheckTinyTree(
    share: {
      id: string
      title: string
      platform: string
      url: string
      extractCode: string | null
      fileTree: FileTreeColumn | null
    },
    apply: boolean
  ): Promise<{ tree: FileTreeNode | null; deleted: boolean }> {
    const Share = db.models.Share
    const old = computeTreeBytes(share.fileTree)
    if (decideTinyTreeAction({ oldBytes: old.bytes, oldKnown: old.known }) !== 'reprobe') {
      return { tree: share.fileTree?.tree ?? null, deleted: false }
    }
    const shortTitle = (share.title || '').slice(0, 40)
    const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)}MB`

    // 1. 重探测（verifyPanLink → buildFileTreeColumn，与 ShareFileTreeService 同链路防漂移）
    let newTree: FileTreeColumn | null = null
    try {
      const probed = await verifyPanLink(share.url, { extractCode: share.extractCode ?? undefined, fetchTree: true })
      newTree = buildFileTreeColumn(probed)
    } catch (e: any) {
      logError(`[AiReview] 小树重探测异常 ${shortTitle}: ${String(e?.message || e).slice(0, 120)}`)
    }
    if (!newTree) {
      logInfo(`[AiReview] 小树重探测未获新树，保守用原树审查（${mb(old.bytes)}）：${shortTitle}`)
      return { tree: share.fileTree?.tree ?? null, deleted: false }
    }
    await Share.update({ fileTree: newTree }, { where: { id: share.id } })
    const fresh = computeTreeBytes(newTree)
    if (fresh.known && fresh.bytes >= TINY_TREE_THRESHOLD_BYTES) {
      logInfo(`[AiReview] 小树重探测修复（${mb(old.bytes)} → ${mb(fresh.bytes)}），用新树审查：${shortTitle}`)
      return { tree: newTree.tree ?? null, deleted: false }
    }

    // 2. 新树仍小：AI 判定是否全部空文件/无效文件
    if (decideTinyTreeAction({ oldBytes: old.bytes, oldKnown: old.known, probeUpdated: true, newBytes: fresh.bytes, newKnown: fresh.known }) !== 'judge') {
      return { tree: newTree.tree ?? null, deleted: false }
    }
    let verdict: { allInvalid: boolean; confidence: number; reason: string } | null = null
    try {
      const prompt = buildTinyTreeJudgePrompt({
        title: share.title || '',
        platform: share.platform || '',
        treeText: renderTreeWithSizes(newTree.tree),
        bytes: fresh.bytes,
        fileCount: newTree.fileCount ?? null
      })
      const r = await chat({ system: prompt.system, user: prompt.user, maxTokens: 1024 })
      verdict = parseTinyTreeVerdict(r.text)
    } catch (e: any) {
      logError(`[AiReview] 小树 AI 判定异常 ${shortTitle}: ${String(e?.message || e).slice(0, 120)}`)
    }
    if (!verdict) return { tree: newTree.tree ?? null, deleted: false }
    const action = decideTinyTreeAction({
      oldBytes: old.bytes,
      oldKnown: old.known,
      probeUpdated: true,
      newBytes: fresh.bytes,
      newKnown: fresh.known,
      aiAllInvalid: verdict.allInvalid,
      aiConfidence: verdict.confidence,
      apply
    })
    if (action !== 'delete') {
      logInfo(`[AiReview] 小树 AI 判定非全空（conf=${verdict.confidence}），正常审查：${shortTitle}`)
      return { tree: newTree.tree ?? null, deleted: false }
    }

    // 3. 删除：先写审查列再软删——paranoid 软删后 update 会因默认 deletedAt IS NULL 条件更新不到行
    await Share.update(
      {
        aiReviewStatus: 'deleted_invalid',
        aiReviewResult: {
          tinyTree: {
            oldBytes: old.bytes,
            newBytes: fresh.bytes,
            allInvalid: verdict.allInvalid,
            confidence: verdict.confidence,
            reason: verdict.reason
          }
        },
        aiReviewedAt: new Date()
      },
      { where: { id: share.id } }
    )
    await Share.destroy({ where: { id: share.id } })
    logInfo(`[AiReview] 小树判定全空，删除（软删可恢复，${mb(fresh.bytes)}）：${shortTitle} — ${verdict.reason}`)
    return { tree: null, deleted: true }
  }

  /**
   * 执行一轮批量审查（await 到整轮结束，返回汇总；进度经 WS 实时推送）
   * 事件 key：share:ai-review:<runId>:progress / :finished
   */
  async runBatch(options: RunBatchOptions = {}): Promise<ReviewSummary> {
    if (this.running) throw new Error('已有 AI 审查任务在运行中')
    const { limit = 50, apply = true, intervalMs = 300, ids, concurrency = 1 } = options
    this.running = true

    const runId = randomUUID()
    const progressKey = `share:ai-review:${runId}:progress`
    const summary: ReviewSummary = { runId, total: 0, stats: {}, applied: {}, aborted: false }

    try {
      const roundStart = Date.now()
      const Share = db.models.Share
      const ShareCategory = db.models.ShareCategory
      if (!Share || !ShareCategory) throw new Error('db.models 中未找到 Share / ShareCategory（模型注册异常）')

      const categories: Array<{ slug: string; name: string }> = (
        await ShareCategory.findAll({ attributes: ['id', 'slug', 'name'] })
      ).map((c: any) => c.toJSON())
      if (categories.length === 0) throw new Error('shareCategory 表为空，无法注入分类枚举')
      const catIdBySlug = new Map(categories.map((c: any) => [c.slug, c.id]))

      // 候选集：上架中 + 未审（aiReviewStatus IS NULL 即断点续跑语义）
      // ids 指定时不过滤 aiReviewStatus/status——定向重审要能救回 failed / content_blocked 等历史行
      const where: Record<string, unknown> = ids && ids.length > 0 ? { id: ids } : { status: 0, aiReviewStatus: null }
      const findOpts: Record<string, unknown> = { where, order: [['createdAt', 'DESC']] }
      if (limit > 0 && !(ids && ids.length > 0)) findOpts.limit = limit
      const rows: any[] = await Share.findAll(findOpts as any)
      summary.total = rows.length

      if (rows.length === 0) {
        logInfo('[AiReview] 无待审条目')
        await realtimeEventBus.publish({ key: `share:ai-review:${runId}:finished`, data: summary })
        return summary
      }

      const systemPrompt = buildSystemPrompt(categories)

      // ---- worker 池（concurrency=1 等价串行；>1 时 N 路并发抢共享游标，熔断全池共享）----
      const workerCount = Math.max(1, Math.min(concurrency, rows.length))
      let cursor = 0 // 共享游标：单线程 JS 事件循环里取号无竞争
      let doneCount = 0
      let abortedLocal = false
      const itemMs: number[] = []

      const processRow = async (index: number): Promise<void> => {
        const row = rows[index]
        const share = row.toJSON()
        const shortTitle = (share.title || '').slice(0, 40)
        const rowStart = Date.now()
        let itemStatus = ''
        try {
          const tree = share.fileTree?.tree ?? null
          if (!tree) {
            itemStatus = 'no_tree'
            await Share.update(
              { aiReviewStatus: 'passed', aiReviewResult: { skipped: 'no_tree' }, aiReviewedAt: new Date() },
              { where: { id: share.id } }
            )
          } else {
            // 内容黑名单预检：命中即 offline_illegal（跳过 LLM，确定性处置）
            const treeTextPre = sampleTree(tree)
            const blockHits = hitBlocklist(`${share.title || ''}\n${treeTextPre}`)
            if (blockHits.length > 0) {
              itemStatus = 'offline_illegal'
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
                aiReviewStatus: itemStatus,
                aiReviewResult: result,
                aiReviewedAt: new Date()
              }
              if (apply) update.status = 1
              await Share.update(update, { where: { id: share.id } })
              if (apply) summary.applied.offline = (summary.applied.offline || 0) + 1
              logInfo(`[AiReview] 黑名单下架（${blockHits.join('、')}）：${shortTitle}`)
            } else {
              // 小树复检（2026-09-15）：<10M 先重探测，仍小则 AI 判定全空/无效，高置信删除
              const tiny = await this.recheckTinyTree(share, apply)
              if (tiny.deleted) {
                itemStatus = 'deleted_invalid'
              } else {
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
                  treeText: sampleTree(tiny.tree),
                  categories
                })

                let { text: raw } = await chat({ system: systemPrompt, user: userPrompt })
                let result: Record<string, any>
                try {
                  result = parseReviewOutput(raw)
                } catch {
                  // 解析失败：整条重试一次（LLM 偶发不守格式）
                  const retry = await chat({ system: systemPrompt, user: userPrompt + '\n\n（再次强调：只输出一个 JSON 对象，不要任何解释或围栏）' })
                  raw = retry.text
                  result = parseReviewOutput(raw)
                }

                itemStatus = mapStatus(result, Boolean(share.tmdbMeta?.manualMatched || share.manualMatch))
                // 合集（works>1）逐作品 TMDB 富化：识别名 → tmdbId/年份/海报，结果一并落 aiReviewResult
                await enrichWorks(result)
                // ⚠️ AI 永不写 tmdbMeta（见文件头边界说明）
                const update: Record<string, unknown> = {
                  aiReviewStatus: itemStatus,
                  aiReviewResult: result,
                  aiReviewedAt: new Date()
                }
                if (apply) {
                  if (itemStatus === 'offline_illegal') update.status = 1
                  if (result.category !== 'other' && result.categoryConfidence >= TH_CATEGORY && catIdBySlug.has(result.category)) {
                    update.categoryId = catIdBySlug.get(result.category)
                    summary.applied.re_category = (summary.applied.re_category || 0) + 1
                  }
                }
                await Share.update(update, { where: { id: share.id } })
                logInfo(
                  `[AiReview] [${index + 1}/${rows.length}] ${itemStatus} ${shortTitle} cat=${result.category}(${result.categoryConfidence}) match=${result.match}(${result.matchConfidence}) legal=${result.legal}(${result.legalConfidence}) works=${result.worksCount}`
                )
              }
            }
          }
        } catch (e: any) {
          if (e instanceof LlmFatalError) {
            // 额度/权限类不可恢复错误：熔断（并发下置共享标志，各 worker 不再领新行）
            abortedLocal = true
            summary.aborted = true
            logError(`[AiReview] LLM 熔断中止：${e.message}`)
            return
          }
          if (e instanceof LlmContentRejectedError) {
            // MiniMax 输入侧敏感拦截（new_sensitive）：主审查的标题/文件名进不了请求体，
            // 换净化输入重审（标题脱敏 + 树只给结构统计零文件名）；再失败标记待人工
            itemStatus = 'content_blocked'
            try {
              const treeS = share.fileTree?.tree ?? null
              const sanitized = buildSanitizedReviewPrompt({
                titleLength: (share.title || '').length,
                platform: share.platform || '',
                summary: summarizeTreeStructure(treeS)
              })
              const sr = await chat({ system: sanitized.system, user: sanitized.user, maxTokens: 1024 })
              const verdict = parseSanitizedVerdict(sr.text)
              const update: Record<string, unknown> = {
                aiReviewStatus: mapStatus(verdict as any, Boolean(share.tmdbMeta?.manualMatched || share.manualMatch)),
                aiReviewResult: {
                  sanitized: true,
                  ...verdict,
                  contentRejected: String(e?.message || e).slice(0, 160)
                },
                aiReviewedAt: new Date()
              }
              if (apply) {
                if (update.aiReviewStatus === 'offline_illegal') update.status = 1
              }
              await Share.update(update, { where: { id: share.id } })
              itemStatus = String(update.aiReviewStatus)
              logInfo(`[AiReview] 敏感拒审→净化重审 ${itemStatus} ${shortTitle} legal=${verdict.legal}(${verdict.legalConfidence}) 依据: ${verdict.legalEvidence}`)
            } catch (se: any) {
              logError(`[AiReview] 敏感拒审且净化重审失败，标记待人工 ${shortTitle}: ${String(se?.message || se).slice(0, 120)}`)
              try {
                await Share.update(
                  { aiReviewStatus: 'content_blocked', aiReviewResult: { contentRejected: String(e?.message || e).slice(0, 160), sanitizeFailed: String(se?.message || se).slice(0, 160) }, aiReviewedAt: new Date() },
                  { where: { id: share.id } }
                )
              } catch {
                /* 落标记失败则仅计数 */
              }
            }
          } else {
            itemStatus = 'failed'
            logError(`[AiReview] 单条审查失败 ${shortTitle}: ${String(e?.message || e)}`)
            try {
              await Share.update({ aiReviewStatus: 'failed', aiReviewedAt: new Date() }, { where: { id: share.id } })
            } catch {
              /* 落失败标记失败则仅计数 */
            }
          }
        }

        summary.stats[itemStatus] = (summary.stats[itemStatus] || 0) + 1
        itemMs.push(Date.now() - rowStart)
        doneCount++
        await realtimeEventBus.publish({
          key: progressKey,
          data: { done: doneCount, total: rows.length, shareId: share.id, title: share.title, status: itemStatus }
        })
      }

      if (workerCount === 1) {
        // 串行：保持原节奏（条间隔限速对网关友好）
        while (cursor < rows.length && !abortedLocal) {
          await processRow(cursor++)
          if (cursor < rows.length && intervalMs > 0) await new Promise((r) => setTimeout(r, intervalMs))
        }
      } else {
        // 并发：N 路 worker 共享游标；条间隔只约束领新行的节奏（防瞬时并发冲击网关）
        const worker = async () => {
          for (;;) {
            if (abortedLocal || cursor >= rows.length) return
            const myIndex = cursor++
            await processRow(myIndex)
            if (intervalMs > 0) await new Promise((r) => setTimeout(r, intervalMs))
          }
        }
        await Promise.all(Array.from({ length: workerCount }, () => worker()))
      }
      logInfo(
        `[AiReview] 本轮完成：total=${summary.total} stats=${JSON.stringify(summary.stats)} applied=${JSON.stringify(summary.applied)} aborted=${summary.aborted} 耗时=${((Date.now() - roundStart) / 1000).toFixed(0)}s 平均=${itemMs.length ? (itemMs.reduce((a, b) => a + b, 0) / itemMs.length / 1000).toFixed(1) : '-'}s/条 并发=${workerCount}`
      )
      await realtimeEventBus.publish({ key: `share:ai-review:${runId}:finished`, data: summary })
      return summary
    } finally {
      this.running = false
    }
  }
}

export const aiReviewService = new AiReviewService()
