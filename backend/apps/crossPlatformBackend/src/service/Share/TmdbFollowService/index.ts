/**
 * 剧集追更 Service（R2）
 *
 * 候选集：mediaType=tv + sourceType=crawl + linkStatus=1（活链；失效的归 R1 换源）+ 有 tmdbId。
 * 追更判定：TMDB /3/tv/{id} 的 seasons[].episode_count 与本地文件树文件名解析出的
 * （最大季，该季最大集）对比——「宁漏不误判」：文件名解析不出集数的一律跳过。
 * 轮询配额：TMDB 调用受配额约束，tv_follow_state.checkedAt 记录每部上次检查时间，
 * 每轮只查最久未查的 batchLimit 部（job 24h × 默认 10 部 → 100 部剧集 10 天轮完一圈）。
 * 收录动作：以官方标题搜同平台替代资源，经 persistResource 管线入库为新行
 * （与 R1 换源同构——同一部剧的多版本经 tmdbId 自然归组，R3 聚合兑现）。
 * 来源：.docs/09-10/攒点工具需求开发文档.md §5.2
 */
import seq from '@/config/db'
import CronConfigRepository from '@/repository/CronConfigRepository'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import { panCrawlService } from '@/service/PanCrawl/PanCrawlService'
import { harvestPageCandidates } from '@/service/PanCrawl/search/pageLinkHarvester'
import { extractPanLinks } from '@/service/PanCrawl/search/panLinkExtractor'
import { LINK_STATUS } from '@/config/shareEnums'
import { info as logInfo } from '@/config/log4j'
import type { FileTreeNode } from '@/schema/share/Share'

const STATE_KEY = 'tv_follow_state'
/** 单条追更最多送入 persistResource 的链接数 */
const MAX_LINKS_PER_FOLLOW = 8

const PLATFORM_SEARCH_SUFFIX: Record<string, string> = {
  BAIDU: '百度网盘',
  QUARK: '夸克网盘',
  ALIYUN: '阿里云盘'
}

export interface TvFollowCandidate {
  id: string
  title: string
  platform: string
  tmdbId: number
  tmdbTitle: string
}

export interface TvFollowItemResult {
  shareId: string
  title: string
  /** hasNew=true 表示 TMDB 有新集且已触发搜索入库 */
  hasNew: boolean
  ok: boolean
  newShareId?: string
  detail: string
}

export interface TvFollowBatchReport {
  candidates: number
  attempted: number
  withNewEpisodes: number
  succeeded: number
  items: TvFollowItemResult[]
}

/** 本地进度解析结果：最大季 + 该季内最大集（宁漏不误判：解析不出返回 null） */
interface LocalProgress {
  maxSeason: number
  maxEp: number
}

/** 递归收集树节点文件/目录名 */
function collectNames(node: FileTreeNode | null | undefined, out: string[] = []): string[] {
  if (!node) return out
  if (node.name) out.push(node.name)
  for (const child of node.children || []) collectNames(child, out)
  return out
}

/**
 * 从文件名解析集数进度（S01E05 / s1e5 / 第12集 / 第12话 / EP12）。
 * 只认强格式：SxxExx 记（季,集）；「第x集/话」视为第一季；EPxx 视为第一季。
 * 1080p/x265 等数字串不会命中（E 前必须非字母数字）。
 */
export function parseLocalProgress(tree: FileTreeNode | null | undefined): LocalProgress | null {
  const names = collectNames(tree)
  let maxSeason = 0
  let maxEp = 0
  let found = false
  for (const name of names) {
    let m: RegExpExecArray | null
    const sxe = /S(\d{1,2})\s*E(\d{1,3})/gi
    while ((m = sxe.exec(name))) {
      const season = Number(m[1])
      const ep = Number(m[2])
      if (season > maxSeason || (season === maxSeason && ep > maxEp)) {
        maxSeason = season
        maxEp = season === maxSeason ? Math.max(maxEp, ep) : ep
      }
      found = true
    }
    const ji = /第\s*(\d{1,4})\s*[集话期]/g
    while ((m = ji.exec(name))) {
      const ep = Number(m[1])
      if (ep > maxEp) maxEp = ep
      found = true
    }
    const epx = /(?:^|[^A-Za-z0-9])E[Pp]?(\d{1,3})(?=$|[^0-9])/g
    while ((m = epx.exec(name))) {
      const ep = Number(m[1])
      if (ep > maxEp) maxEp = ep
      found = true
    }
  }
  return found ? { maxSeason: maxSeason || 1, maxEp } : null
}

export default class TmdbFollowService {
  private configRepo = new CronConfigRepository()

  private async getCheckedAtMap(): Promise<Record<string, string>> {
    const state = await this.configRepo.getJson<{ checkedAt?: Record<string, string> }>(STATE_KEY, {})
    return state.checkedAt || {}
  }

  private async markChecked(shareId: string): Promise<void> {
    const state = await this.configRepo.getJson<{ checkedAt?: Record<string, string> }>(STATE_KEY, {})
    const next = { ...state, checkedAt: { ...(state.checkedAt || {}), [shareId]: new Date().toISOString() } }
    await this.configRepo.setJson(STATE_KEY, next, '剧集追更轮询状态（R2）')
  }

  /** 候选集（只读）：活链剧集 + 有 tmdbId；按上次检查时间最旧优先取 limit 部（配额分批轮询） */
  async findTvCandidates(limit: number): Promise<TvFollowCandidate[]> {
    const checkedAt = await this.getCheckedAtMap()
    const rows: any[] = await seq.query(
      `SELECT id, title, platform,
              JSON_EXTRACT(tmdbMeta, '$.tmdbId') AS tmdbId,
              JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.title')) AS tmdbTitle
         FROM share
        WHERE deletedAt IS NULL AND sourceType = 'crawl' AND linkStatus = 1
          AND tmdbMeta IS NOT NULL
          AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.mediaType')) = 'tv'
          AND JSON_EXTRACT(tmdbMeta, '$.tmdbId') IS NOT NULL
        ORDER BY updatedAt DESC
        LIMIT 300`
    ).then(r => (Array.isArray(r) ? (r[0] as any[]) : []))
    return rows
      .map(r => ({
        row: r,
        checked: checkedAt[String(r.id)] ? new Date(checkedAt[String(r.id)]).getTime() : 0
      }))
      .sort((a, b) => a.checked - b.checked) // 从未查过的（0）最优先
      .slice(0, Math.max(1, limit))
      .map(({ row }) => ({
        id: String(row.id),
        title: String(row.title || ''),
        platform: String(row.platform || ''),
        tmdbId: Number(row.tmdbId),
        tmdbTitle: row.tmdbTitle ? String(row.tmdbTitle) : String(row.title || '')
      }))
  }

  /** 单部剧集追更检查：TMDB 最新集数 vs 本地文件树进度，有新集则搜同平台资源入库 */
  async checkOne(candidate: TvFollowCandidate): Promise<TvFollowItemResult> {
    const base = { shareId: candidate.id, title: candidate.tmdbTitle }
    const detail = await tmdbMetaService.tmdbGet(`/3/tv/${candidate.tmdbId}`, { language: 'zh-CN' })

    // 已完结剧不再追更：记检查时间后长期跳过（每轮排序会把它排到最后）
    if (detail && detail.in_production === false) {
      await this.markChecked(candidate.id)
      return { ...base, hasNew: false, ok: true, detail: '剧集已完结，跳过追更' }
    }

    // TMDB 侧：至 maxSeason 季为止的应有总集数（排除 season_number=0 特别篇）
    const progress = parseLocalProgress((await this.loadTree(candidate.id)) as any)
    if (!progress) {
      await this.markChecked(candidate.id)
      return { ...base, hasNew: false, ok: true, detail: '文件树解析不出集数（宁漏不误判），跳过' }
    }
    const seasons: Array<{ season_number: number; episode_count: number }> = detail?.seasons || []
    const expected = seasons
      .filter(s => s.season_number >= 1 && s.season_number <= progress.maxSeason)
      .reduce((sum, s) => sum + (s.episode_count || 0), 0)
    const newerSeasonExists = seasons.some(s => s.season_number > progress.maxSeason && (s.episode_count || 0) > 0)
    if (!expected && !newerSeasonExists) {
      await this.markChecked(candidate.id)
      return { ...base, hasNew: false, ok: true, detail: 'TMDB 无季集数据，跳过' }
    }
    if (progress.maxEp >= expected && !newerSeasonExists) {
      await this.markChecked(candidate.id)
      return { ...base, hasNew: false, ok: true, detail: `已追平（本地 S${progress.maxSeason}E${progress.maxEp} / TMDB 应有 ${expected} 集）` }
    }

    // 有新集：搜同平台替代资源入库（与 R1 换源同构的搜索单元）
    const searchSuffix = PLATFORM_SEARCH_SUFFIX[candidate.platform]
    const query = [candidate.tmdbTitle, searchSuffix].filter(Boolean).join(' ').trim()
    try {
      const provider = await panCrawlService.getSearchProvider()
      const result = await provider.search(query, 1, searchSuffix || undefined)
      let pageCandidates: any[] = []
      try {
        pageCandidates = await harvestPageCandidates(result.results)
      } catch {
        // 页面探索线失败降级，仅用 snippet 线
      }
      const links = extractPanLinks([...result.results, ...pageCandidates]).slice(0, MAX_LINKS_PER_FOLLOW)
      if (!links.length) {
        await this.markChecked(candidate.id)
        return { ...base, hasNew: true, ok: false, detail: `发现新集（本地 S${progress.maxSeason}E${progress.maxEp} / 应有 ${expected}）但搜索无网盘链接` }
      }
      for (const link of links) {
        const { share, created } = await panCrawlService.persistResource('tvfollow', candidate.tmdbTitle, query, link, null)
        if (created && share && Number((share as any).linkStatus) !== LINK_STATUS.INVALID) {
          await this.markChecked(candidate.id)
          logInfo(`[TmdbFollowService] 追更收录: ${candidate.id}(${candidate.tmdbTitle}) -> 新行 ${(share as any).id}`)
          return { ...base, hasNew: true, ok: true, newShareId: (share as any).id, detail: `新集资源已入库（本地 S${progress.maxSeason}E${progress.maxEp} / 应有 ${expected}）` }
        }
      }
      await this.markChecked(candidate.id)
      return { ...base, hasNew: true, ok: false, detail: `发现新集但 ${links.length} 条候选全部重复或未通过验活` }
    } catch (e: any) {
      await this.markChecked(candidate.id)
      return { ...base, hasNew: true, ok: false, detail: `追更搜索异常: ${String(e?.message || e).slice(0, 120)}` }
    }
  }

  private async loadTree(shareId: string): Promise<unknown> {
    const rows: any[] = await seq.query(
      `SELECT fileTree FROM share WHERE id = ? AND deletedAt IS NULL`,
      { replacements: [shareId] }
    ).then(r => (Array.isArray(r) ? (r[0] as any[]) : []))
    return rows[0]?.fileTree ? (typeof rows[0].fileTree === 'string' ? JSON.parse(rows[0].fileTree) : rows[0].fileTree) : null
  }

  /** 批量追更入口（job 调用）：选最久未查的 K 部逐条检查 */
  async followBatch(batchLimit = 10): Promise<TvFollowBatchReport> {
    const candidates = await this.findTvCandidates(Math.max(1, batchLimit))
    const report: TvFollowBatchReport = {
      candidates: candidates.length, attempted: 0, withNewEpisodes: 0, succeeded: 0, items: []
    }
    for (const candidate of candidates) {
      report.attempted += 1
      const item = await this.checkOne(candidate)
      if (item.hasNew) report.withNewEpisodes += 1
      if (item.ok && item.hasNew) report.succeeded += 1
      report.items.push(item)
    }
    logInfo(`[TmdbFollowService] 本轮追更完成: 检查 ${report.attempted}，发现新集 ${report.withNewEpisodes}，收录成功 ${report.succeeded}`)
    return report
  }
}

export const tmdbFollowService = new TmdbFollowService()
