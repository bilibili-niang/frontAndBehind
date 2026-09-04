import type { KeywordProvider } from '../PanCrawlService'
import { info as logInfo, error as logError, detailOnlyLogger } from '@/config/log4j'
import { sampleFromLibrary, shuffleArray } from './keywordLibrary'
import { DESKTOP_UA, requestWithTimeout } from '@/utils/httpFetch'

interface MovieItem {
  title: string
  source: string
}

/** 关键词来源（前端传 string[]，后端归一化） */
export type KeywordSource = 'douban' | 'maoyan'

/** 豆瓣 tag：热门 / 高分走 movie，电视剧 / 综艺走 tv */
export type DoubanTag = '热门' | '高分' | '电视剧' | '综艺'

/** 豆瓣 tag → 豆瓣搜索 API 参数映射 */
const DOUBAN_TAG_API_MAP: Record<DoubanTag, { type: 'movie' | 'tv'; tag: string }> = {
  热门: { type: 'movie', tag: '热门' },
  高分: { type: 'movie', tag: '豆瓣高分' },
  电视剧: { type: 'tv', tag: '热门' },
  综艺: { type: 'tv', tag: '综艺' }
}

export interface MovieKeywordCollectorOptions {
  /** 来源列表，默认 ['douban', 'maoyan'] */
  sources?: KeywordSource[]
  /** 豆瓣标签列表（多 tag 轮换），默认 ['热门'] */
  doubanTags?: DoubanTag[]
  /** 自定义 fetch（测试用） */
  fetchImpl?: typeof fetch
}

/**
 * 电影/电视关键词收集器
 * - 多来源：豆瓣（多 tag 轮换）+ 猫眼
 * - suffix 已不在此处拼接（统一在 PanCrawlService.runTask 拼接），返回纯标题
 * - tag 轮换：每轮 collector 调用只取一个 tag，减少豆瓣反爬特征
 * - 同源去重 + 跨源去重按 title 完全匹配
 */
export class MovieKeywordCollector implements KeywordProvider {
  private readonly sources: KeywordSource[]
  private readonly doubanTags: DoubanTag[]
  private readonly fetchImpl: typeof fetch
  private roundCounter = 0  // 用于多 tag 轮换

  constructor(options: MovieKeywordCollectorOptions = {}) {
    this.sources = options.sources || ['douban', 'maoyan']
    this.doubanTags = options.doubanTags && options.doubanTags.length > 0 ? options.doubanTags : ['热门', '高分', '电视剧', '综艺']
    this.fetchImpl = options.fetchImpl || fetch
  }

  async collect(input: {
    keywordLimit: number
    pageLimit: number
    /** 按任务配置传入（无状态：并发任务互不污染；缺省用构造配置） */
    sources?: KeywordSource[]
    doubanTags?: DoubanTag[]
  }): Promise<string[]> {
    const { keywordLimit } = input
    const sources = input.sources?.length ? input.sources : this.sources
    const doubanTags = input.doubanTags?.length ? input.doubanTags : this.doubanTags
    const allMovies: MovieItem[] = []

    // 聚合全部配置的豆瓣标签（单标签池太小，冷却过滤后经常不足；
    // 多标签合并扩大候选池，roundCounter 仅用于打乱起点）
    const doubanTag = doubanTags[this.roundCounter % doubanTags.length]
    this.roundCounter += 1

    // 从各来源爬取电影列表；douban 来源遍历全部标签聚合
    for (const source of sources) {
      try {
        const movies: MovieItem[] = []
        if (source === 'douban') {
          for (const tag of doubanTags) {
            try {
              const list = await this.fetchDoubanByTag(tag)
              movies.push(...list)
              detailOnlyLogger.trace(`[MovieKeywordCollector] douban tag=${tag} 获取 ${list.length} 部`)
            } catch (e: any) {
              logError(`[MovieKeywordCollector] douban tag=${tag} 获取失败: ${e?.message}`)
            }
          }
        } else {
          movies.push(...(await this.fetchFromSource(source)))
        }
        allMovies.push(...movies)
        detailOnlyLogger.trace(`[MovieKeywordCollector] 从 ${source} 合计获取 ${movies.length} 部电影`)
      } catch (e: any) {
        logError(`[MovieKeywordCollector] 从 ${source} 获取电影失败: ${e?.message}`)
      }
    }

    if (allMovies.length === 0) {
      detailOnlyLogger.trace('[MovieKeywordCollector] 未获取到任何电影')
      return []
    }

    // 混入内置经典片库：豆瓣/猫眼每日热门偏新片，老片网盘资源密度更高，
    // 抽 2 倍量进入候选池（打乱后与每日热门一起竞争 keywordLimit 名额）
    for (const title of sampleFromLibrary(keywordLimit * 2)) {
      allMovies.push({ title, source: 'library' })
    }

    // 去重（按电影名称）
    const seen = new Set<string>()
    const uniqueMovies = allMovies.filter(m => {
      if (seen.has(m.title)) return false
      seen.add(m.title)
      return true
    })

    // 随机打乱并取指定数量（Fisher-Yates，sort(() => Math.random() - 0.5) 分布有偏已弃用）
    const shuffled = shuffleArray(uniqueMovies)
    const selected = shuffled.slice(0, Math.min(keywordLimit, shuffled.length))

    // 返回纯标题（suffix 不再内拼，由 runTask 统一拼接）
    const keywords = selected.map(m => m.title)

    detailOnlyLogger.trace(`[MovieKeywordCollector] 本轮 tag=${doubanTag} 选择 ${keywords.length} 个关键词`)
    return keywords
  }

  private async fetchFromSource(source: KeywordSource): Promise<MovieItem[]> {
    switch (source) {
      case 'douban':
        // 兜底：直接取热门（已通过 fetchDoubanByTag 处理）
        return this.fetchDoubanByTag('热门')
      case 'maoyan':
        return this.fetchMaoyanHot()
      default:
        logError(`[MovieKeywordCollector] 未知来源: ${source}`)
        return []
    }
  }

  /**
   * 按指定豆瓣 tag 拉取电影/电视列表
   * tag → API type + tag 字符串映射见 DOUBAN_TAG_API_MAP
   */
  private async fetchDoubanByTag(tag: DoubanTag): Promise<MovieItem[]> {
    const mapping = DOUBAN_TAG_API_MAP[tag]
    const movies: MovieItem[] = []
    const apiUrl = `https://movie.douban.com/j/search_subjects?type=${mapping.type}&tag=${encodeURIComponent(mapping.tag)}&page_limit=50&page_start=0`

    try {
      const response = await requestWithTimeout(
        apiUrl,
        {
          headers: {
            'User-Agent': DESKTOP_UA,
            'Referer': 'https://movie.douban.com/'
          }
        },
        10000,
        this.fetchImpl
      )

      if (response.ok) {
        const data = await response.json() as any
        if (data?.subjects) {
          for (const item of data.subjects) {
            if (item.title) {
              movies.push({ title: item.title, source: `douban_${tag}` })
            }
          }
        }
      } else {
        detailOnlyLogger.trace(`[MovieKeywordCollector] 豆瓣 API HTTP ${response.status}`)
      }
    } catch (e: any) {
      logError(`[MovieKeywordCollector] 豆瓣 API 请求失败 (tag=${tag}): ${e?.message}`)
    }

    // API 失败回退到 HTML 抓取
    if (movies.length === 0) {
      try {
        const htmlUrl = 'https://movie.douban.com/cinema/nowplaying/'
        const response = await requestWithTimeout(
          htmlUrl,
          { headers: { 'User-Agent': DESKTOP_UA } },
          10000,
          this.fetchImpl
        )

        if (response.ok) {
          const html = await response.text()
          const titleMatches = html.match(/title="([^"]+)"/g) || []
          for (const match of titleMatches) {
            const title = match.replace('title="', '').replace('"', '')
            if (title && title.length > 1 && title.length < 30) {
              movies.push({ title, source: 'douban_html' })
            }
          }
        }
      } catch (e: any) {
        logError(`[MovieKeywordCollector] 豆瓣 HTML 请求失败: ${e?.message}`)
      }
    }

    return movies
  }

  /**
   * 从猫眼电影获取即将上映电影列表
   */
  private async fetchMaoyanHot(): Promise<MovieItem[]> {
    const movies: MovieItem[] = []

    try {
      const apiUrl = 'https://apis.maoyan.com/mmdb/v7/list/will.json?ci=10&type=0&offset=0&limit=50'
      const response = await requestWithTimeout(
        apiUrl,
        {
          headers: {
            'User-Agent': DESKTOP_UA,
            'Referer': 'https://maoyan.com/'
          }
        },
        10000,
        this.fetchImpl
      )

      if (response.ok) {
        const data = await response.json() as any
        if (data?.data?.coming) {
          for (const item of data.data.coming) {
            if (item.nm) {
              movies.push({ title: item.nm, source: 'maoyan' })
            }
          }
        }
      } else {
        detailOnlyLogger.trace(`[MovieKeywordCollector] 猫眼 API HTTP ${response.status}`)
      }
    } catch (e: any) {
      logError(`[MovieKeywordCollector] 猫眼 API 请求失败: ${e?.message}`)
    }

    return movies
  }
}