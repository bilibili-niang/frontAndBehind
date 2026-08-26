import type { KeywordProvider } from '../PanCrawlService'
import { info as logInfo, error as logError, detailOnlyLogger } from '@/config/log4j'

interface MovieItem {
  title: string
  source: string
}

/**
 * 电影关键词收集器
 * 从多个来源聚合热门电影列表，构造搜索关键词
 */
export class MovieKeywordCollector implements KeywordProvider {
  private readonly searchSuffix: string
  private readonly sources: string[]

  constructor(options: {
    searchSuffix?: string
    sources?: string[]
  } = {}) {
    this.searchSuffix = options.searchSuffix || '4K 夸克网盘 百度网盘 阿里云盘'
    this.sources = options.sources || ['douban']
  }

  async collect(input: { keywordLimit: number; pageLimit: number }): Promise<string[]> {
    const { keywordLimit } = input
    const allMovies: MovieItem[] = []

    // 从各来源爬取电影列表
    for (const source of this.sources) {
      try {
        const movies = await this.fetchFromSource(source)
        allMovies.push(...movies)
        detailOnlyLogger.trace(`[MovieKeywordCollector] 从 ${source} 获取 ${movies.length} 部电影`)
      } catch (e: any) {
        logError(`[MovieKeywordCollector] 从 ${source} 获取电影失败: ${e?.message}`)
      }
    }

    if (allMovies.length === 0) {
      detailOnlyLogger.trace('[MovieKeywordCollector] 未获取到任何电影')
      return []
    }

    // 去重（按电影名称）
    const seen = new Set<string>()
    const uniqueMovies = allMovies.filter(m => {
      if (seen.has(m.title)) return false
      seen.add(m.title)
      return true
    })

    // 随机打乱并取指定数量
    const shuffled = [...uniqueMovies].sort(() => Math.random() - 0.5)
    const selected = shuffled.slice(0, Math.min(keywordLimit, shuffled.length))

    // 构造搜索关键词
    const keywords = selected.map(m => `${m.title} ${this.searchSuffix}`.trim())

    detailOnlyLogger.trace(`[MovieKeywordCollector] 最终选择 ${keywords.length} 个关键词`)
    return keywords
  }

  private async fetchFromSource(source: string): Promise<MovieItem[]> {
    switch (source) {
      case 'douban':
        return this.fetchDoubanHot()
      case 'maoyan':
        return this.fetchMaoyanHot()
      default:
        logError(`[MovieKeywordCollector] 未知来源: ${source}`)
        return []
    }
  }

  /**
   * 从豆瓣电影获取正在热映电影列表
   * 使用豆瓣 API：https://movie.douban.com/cinema/nowplaying/
   */
  private async fetchDoubanHot(): Promise<MovieItem[]> {
    const movies: MovieItem[] = []

    try {
      // 方法1：使用豆瓣 API
      const apiUrl = 'https://movie.douban.com/j/search_subjects?type=movie&tag=%E7%83%AD%E9%97%A8&page_limit=50&page_start=0'
      const response = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': 'https://movie.douban.com/'
        },
        signal: AbortSignal.timeout(10000)
      })

      if (response.ok) {
        const data = await response.json() as any
        if (data?.subjects) {
          for (const item of data.subjects) {
            if (item.title) {
              movies.push({ title: item.title, source: 'douban' })
            }
          }
        }
      }
    } catch (e: any) {
      logError(`[MovieKeywordCollector] 豆瓣 API 请求失败: ${e?.message}`)
    }

    // 如果 API 失败，尝试备用方法
    if (movies.length === 0) {
      try {
        const htmlUrl = 'https://movie.douban.com/cinema/nowplaying/'
        const response = await fetch(htmlUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          signal: AbortSignal.timeout(10000)
        })

        if (response.ok) {
          const html = await response.text()
          // 从 HTML 中提取电影名称（简化处理）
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
   * 从猫眼电影获取热映电影列表
   * 注意：猫眼有反爬机制，可能需要更复杂的处理
   */
  private async fetchMaoyanHot(): Promise<MovieItem[]> {
    const movies: MovieItem[] = []

    try {
      const apiUrl = 'https://apis.maoyan.com/mmdb/v7/list/will.json?ci=10&type=0&offset=0&limit=50'
      const response = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': 'https://maoyan.com/'
        },
        signal: AbortSignal.timeout(10000)
      })

      if (response.ok) {
        const data = await response.json() as any
        if (data?.data?.coming) {
          for (const item of data.data.coming) {
            if (item.nm) {
              movies.push({ title: item.nm, source: 'maoyan' })
            }
          }
        }
      }
    } catch (e: any) {
      logError(`[MovieKeywordCollector] 猫眼 API 请求失败: ${e?.message}`)
    }

    return movies
  }
}
