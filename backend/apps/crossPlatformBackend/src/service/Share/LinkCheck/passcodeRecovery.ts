/**
 * 分享链接提取码找回（反搜收录页 → 配对候选码）
 *
 * 针对「分享活着但缺提取码 → 探测器拿不到文件树」的存量数据：
 * 用资源标题/链接反搜第三方收录页，在含目标资源 ID 的页面里就近配对提取码候选，
 * 候选码交调用方用对应平台 verify 实证（百度 /share/verify、夸克 verifyQuarkPasscode），
 * 实证通过才可回填。本模块只负责"找码"，不负责"验码"和"写库"。
 *
 * 2026-09-08 百度 31 条存量实测（recover-batch）：命中率 0%，卡点 = 链接是否被
 * 第三方收录；夸克侧复用同一套反搜配对逻辑（passcodeRecovery 泛化自该次经验）。
 *
 * 搜索实现由调用方注入（opts.search）：正式管线可传 providerRegistry 默认 provider，
 * demo 传 UapiProvider 实例（500 瞬时波动的重试也在注入层处理）。
 */

import { extractCodeAroundIndex } from '@/service/PanCrawl/search/panLinkExtractor'
import type { SearchResult } from '@/service/PanCrawl/search/types'

/** 已支持找回的平台（其余平台免码或无 verify 手段，不进找回范围） */
export type RecoveryPlatform = 'BAIDU' | 'QUARK'

/** 平台资源 ID 提取：配对页必须出现同一 ID 才算命中（防聚合页多资源串码） */
const RESOURCE_ID_EXTRACTORS: Record<RecoveryPlatform, (url: string) => string | null> = {
  // 百度短链开头 1 是固定前缀不是数据（同 baiduProber.extractSurl）
  BAIDU: url => url.match(/pan\.baidu\.com\/s\/1([A-Za-z0-9_-]+)/)?.[1] || null,
  QUARK: url => url.match(/pan\.quark\.cn\/s\/([a-zA-Z0-9_-]{6,})/)?.[1] || null
}

/** 平台名搜索后缀（标题线搜索词用） */
const PLATFORM_SEARCH_SUFFIX: Record<RecoveryPlatform, string> = {
  BAIDU: '百度网盘',
  QUARK: '夸克网盘'
}

/** 通用 URL 收集（与 panLinkExtractor 的 PAN_URL 排除集同源；markdown 尾巴由配对前剥离） */
const PAN_URL = /https?:\/\/[^\s<>"']+/gi

/** 反搜命中的收录页与其配对到的码 */
export interface RecoveryHitPage {
  pageUrl: string
  pageTitle: string
  /** 页面中含目标资源 ID 的那条盘链 */
  matchedUrl: string
  code: string
}

export interface SearchPasscodeCandidatesResult {
  /** 实际执行的搜索词（标题线 / 库内关键词线 / 反搜 URL 线） */
  queries: string[]
  hitPages: RecoveryHitPage[]
  /** 去重后的候选码（调用方逐个 verify） */
  candidates: string[]
  /** found-candidates=有候选 / no-index-page=没有任何页面含目标 ID / index-no-code=命中页但没配到码 */
  outcome: 'found-candidates' | 'no-index-page' | 'index-no-code'
}

export interface SearchPasscodeOptions {
  /**
   * 搜索实现注入：query → 结果列表。
   * 实现方自行处理重试/限额熔断（RateLimitError 抛出会被本模块透传终止）
   */
  search: (query: string) => Promise<SearchResult[]>
  /** 追加搜索词（如库内爬取关键词），为空跳过 */
  extraQueries?: string[]
}

/**
 * 对单条缺码资源反搜候选提取码：
 * 1. 构造搜索词：标题线（`{title} {平台名} 提取码`）+ extraQueries（库内关键词）+ 反搜 URL 线
 *    （标题线优先——2026-09-08 实测引擎不精确索引收录页，反搜 URL 线命中率低，仅兜底）
 * 2. 每条结果的 title/snippet/pageHtml 拼为页面文本，必须含目标资源 ID 才算命中收录页
 * 3. 命中页内找含 ID 的盘链位置，extractCodeAroundIndex 在其 220 字窗内就近配对码
 */
export async function searchPasscodeCandidates(
  platform: RecoveryPlatform,
  target: { url: string; title: string; searchQuery?: string | null },
  opts: SearchPasscodeOptions
): Promise<SearchPasscodeCandidatesResult> {
  const resourceId = RESOURCE_ID_EXTRACTORS[platform](target.url)
  if (!resourceId) throw new Error(`无法从 URL 提取平台资源 ID: ${target.url}`)

  // 搜索词去重构造；标题为空的极端情况只反搜 URL
  const queries: string[] = []
  const pushQuery = (q: string | null | undefined) => {
    const v = (q || '').trim()
    if (v && !queries.includes(v)) queries.push(v)
  }
  pushQuery(target.title ? `${target.title} ${PLATFORM_SEARCH_SUFFIX[platform]} 提取码` : null)
  pushQuery(target.searchQuery)
  pushQuery(target.url)

  const hitPages: RecoveryHitPage[] = []
  const candidateSet = new Set<string>()
  /** 是否见过含目标 ID 的页面（区分「没命中收录页」与「命中页但没配到码」） */
  let sawIdPage = false

  for (const query of queries) {
    const results = await opts.search(query)
    for (const result of results) {
      const text = `${result.title} ${result.snippet} ${result.pageHtml ?? ''}`
      if (!text.includes(resourceId)) continue
      sawIdPage = true

      // 页面含目标 ID：找含 ID 的盘链位置，逐个就近配对
      const matcher = new RegExp(PAN_URL.source, 'gi')
      let m: RegExpExecArray | null
      while ((m = matcher.exec(text))) {
        const rawUrl = m[0]
        if (!rawUrl.includes(resourceId)) continue
        // 位置在原文上计算，markdown 尾巴不影响窗配对
        const code = extractCodeAroundIndex(text, m.index, rawUrl.length)
        if (!code) continue
        hitPages.push({ pageUrl: result.url, pageTitle: result.title, matchedUrl: rawUrl, code })
        candidateSet.add(code)
      }
    }
    // 标题线已配到候选就不再烧后续搜索词（反搜 URL 线仅兜底）
    if (candidateSet.size > 0) break
  }

  return {
    queries,
    hitPages,
    candidates: [...candidateSet],
    outcome: candidateSet.size > 0 ? 'found-candidates' : sawIdPage ? 'index-no-code' : 'no-index-page'
  }
}
