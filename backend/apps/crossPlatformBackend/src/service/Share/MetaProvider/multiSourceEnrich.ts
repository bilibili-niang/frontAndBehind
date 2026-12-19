/**
 * 多源标题富化编排（2026-12-12，LLM 识别失败根因修复）
 *
 * 背景：自动识别/富化链（ItemLlmMatchJob、enrichWorks）此前只查 TMDB，
 * 国产综艺/网剧（如「喜人奇妙夜3」）TMDB 未收录即 notFound；但优酷/Bangumi/豆瓣
 * Provider 早已具备搜索+详情能力，手动绑定也走它们——本模块把该能力接入自动链。
 *
 * 编排顺序：TMDB → youku → bangumi → douban → hongguo。任一源命中「相似度达标」的首选即停。
 * 红果追加在最后（不前置）：短剧专用源，前置会让普通影视冷门片名误配短剧；短剧在前四源必 miss
 * 或 bangumi 错配（被守卫过滤），最终落到红果——2026-12-13 短剧富化根因修复。
 * 相似度守卫用 titleSimilarity.isTitleMatch（cleanDisplayTitle + 编辑距离 + 季号归一），
 * 拒绝 popularity/同名错配，沿用 hongguo 的「宁缺勿错配」原则。
 *
 * 失败语义：全源未中返回 null，由调用方构造 notFound 结构——本模块不伪造 meta。
 * 单源网络失败只降级该源（Promise 内 try/catch），不让整体识别中断。
 */
import type { TmdbMetaColumn, TmdbMetaSource } from '@/schema/share/Share'
import { detailOnlyLogger } from '@/config/log4j'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import { getMetaProvider } from './index'
import { pickBestTitleMatch } from './titleSimilarity'
import type { SearchableMetaSource } from './types'

/**
 * 非 TMDB 兜底源顺序：优酷（国产综艺/网剧）→ Bangumi（三次元）→ 豆瓣（冷门影视）→ 红果（短剧）。
 * 红果放量最后：短剧在影视源必 miss（bangumi 错配会被 pickBestTitleMatch 守卫过滤），
 * 落到红果精确命中；前置则会让普通影视冷门片名误配短剧库。
 */
const FALLBACK_SOURCES: SearchableMetaSource[] = ['youku', 'bangumi', 'douban', 'hongguo']

/** 命中结果：meta 自带 source 字段（youku/bangumi/douban/tmdb），供写回 externalSource */
export interface MultiSourceHit {
  meta: TmdbMetaColumn
  source: TmdbMetaSource
  /** 命中源返回的展示标题（可能与 meta.title 一致） */
  matchedTitle: string
}

/**
 * 按标题多源富化。先 TMDB（含其缓存/守卫），未中再依次兜底源。
 *
 * @param query 已清洗的标准片名（来自 titleIdentify / normalizeWorkQueryTitle）
 * @param mediaType 媒体类型提示（保留为兼容入参；兜底源已按候选自带类型检索，不再据此硬过滤）
 * @param opts.skipTmdb 调用方已单独试过 TMDB 时可跳过，避免重复请求
 * @param opts.extraQueries 文件树证据抽出的外语文片名备选词（如英文原名）；主 query 全源落空后依次尝试，
 *   备选词只跑 TMDB 英文库（兜底源以中文译名为主，原名命中率低），控制外部请求量。
 */
export async function enrichByTitleMultiSource(
  query: string,
  _mediaType: 'movie' | 'tv' = 'tv',
  opts: { skipTmdb?: boolean; extraQueries?: string[] } = {}
): Promise<MultiSourceHit | null> {
  const queries = [...new Set(
    [query, ...(opts.extraQueries ?? [])]
      .map((q) => String(q ?? '').trim())
      .filter(Boolean)
  )]
  if (!queries.length) return null

  for (let idx = 0; idx < queries.length; idx++) {
    const q = queries[idx]
    const isPrimary = idx === 0

    // ① TMDB（保留其持久缓存与既有相似度守卫）
    if (!opts.skipTmdb) {
      try {
        const tmdbMeta = await tmdbMetaService.enrichByTitle(q)
        if (tmdbMeta && !tmdbMeta.notFound && Number(tmdbMeta.tmdbId) > 0) {
          return { meta: tmdbMeta, source: 'tmdb', matchedTitle: String(tmdbMeta.title ?? q) }
        }
      } catch (e) {
        detailOnlyLogger.warn(`[MultiSourceEnrich] TMDB 富化异常 query="${q}": ${(e as Error).message}`)
      }
    }

    // ② 兜底源：仅主 query 跑优酷 / Bangumi / 豆瓣 / 红果；备选外文原名只走 TMDB（见 opts 说明）
    if (!isPrimary) continue
    for (const source of FALLBACK_SOURCES) {
      try {
        const provider = getMetaProvider(source)
        const result = await provider.search(q, 'multi', 1)
        const candidates = (result?.results ?? []).filter((c) => c.mediaType !== 'book')
        // 挑最佳而非取首个达标：季号精确一致的主干同名候选优先（避免「喜人奇妙夜3」命中第一季）
        const candidate = pickBestTitleMatch(q, candidates)
        if (!candidate) continue
        const meta = await provider.fetchDetail(candidate.externalId, candidate.mediaType)
        if (!meta || Number(meta.tmdbId) <= 0) continue
        detailOnlyLogger.info(
          `[MultiSourceEnrich] "${q}" → ${source}:${candidate.externalId} "${candidate.title}" (${meta.title ?? '-'})`
        )
        return { meta, source: meta.source ?? source, matchedTitle: candidate.title }
      } catch (e) {
        // 单源失败（被墙/超时/反代未配）只降级，继续下一源
        detailOnlyLogger.warn(`[MultiSourceEnrich] ${source} 兜底失败 query="${q}": ${(e as Error).message}`)
      }
    }
  }
  return null
}
