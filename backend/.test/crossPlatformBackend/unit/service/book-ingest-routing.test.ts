/**
 * 电子书入库分流单测（2026-12-02 电子书误走 TMDB 致无封面修复）
 *
 * 覆盖两层：
 *   1. isBookLikeTitle/cleanBookQuery 纯函数（保守形态判定 + 搜索词清洗，供存量脚本复用）
 *   2. MetaEnrichService.enrichForIngest 真实分流——用假 Provider 替换注册表，
 *      证明书籍标题走 googlebooks/douban 且 TMDB 零调用，影视标题仍只走 TMDB。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/book-ingest-routing.test.ts
 */
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'

import { providers, type MetaProvider, type SearchableMetaSource } from '@/service/Share/MetaProvider'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import {
  metaEnrichService,
  isBookLikeTitle as indexIsBookLikeTitle,
  cleanBookQuery as indexCleanBookQuery,
  inferBookByTitle,
  cleanBookQueryTitle,
  classifyTree
} from '@/service/Share/MetaEnrichService'
// 存量脚本走轻量纯函数路径（不触发 index.ts 的 Sequelize 依赖图）
import { isBookLikeTitle, cleanBookQuery } from '@/service/Share/MetaEnrichService/bookTitle'
import type { FileTreeNode, TmdbMetaColumn } from '@/schema/share/Share'

const originalProviders = { ...providers }
const calls: string[] = []

afterEach(() => {
  for (const key of Object.keys(originalProviders) as SearchableMetaSource[]) {
    ;(providers as any)[key] = originalProviders[key]
  }
  delete (tmdbMetaService as any).enrichByTitle
  calls.length = 0
})

function makeMeta(source: 'googlebooks' | 'douban' | 'tmdb', title: string): TmdbMetaColumn {
  return {
    tmdbId: 101,
    source,
    mediaType: source === 'tmdb' ? 'movie' : 'book',
    title,
    originalTitle: null,
    releaseDate: null,
    year: null,
    posterPath: `https://poster.test/${title}.jpg`,
    backdropPath: null,
    overview: '',
    voteAverage: null,
    genres: [],
    retrievedAt: new Date().toISOString()
  }
}

/** 假 Provider：记录 search/fetchDetail 调用；behaviour 控制成功 / 抛错 / 空结果 */
function stubProvider(
  source: 'googlebooks' | 'douban',
  behaviour: 'ok' | 'throw' | 'empty',
  meta: TmdbMetaColumn
): MetaProvider {
  return {
    source,
    search: async (query: string) => {
      calls.push(`${source}:search:${query}`)
      if (behaviour === 'throw') throw new Error(`${source} 源不可用`)
      if (behaviour === 'empty') return { results: [], totalResults: 0, totalPages: 0 }
      return {
        results: [{
          externalId: 101,
          source,
          mediaType: 'book' as const,
          title: meta.title,
          originalTitle: null,
          releaseDate: null,
          year: null,
          posterPath: meta.posterPath,
          overview: '',
          voteAverage: null,
          genres: []
        }],
        totalResults: 1,
        totalPages: 1
      }
    },
    fetchDetail: async () => {
      calls.push(`${source}:detail`)
      return meta
    }
  } as MetaProvider
}

function stubTmdb(meta: TmdbMetaColumn): void {
  ;(tmdbMetaService as any).enrichByTitle = async (query: string) => {
    calls.push(`tmdb:enrichByTitle:${query}`)
    return meta
  }
}

function bookTree(): FileTreeNode {
  return {
    name: 'root',
    type: 'dir',
    children: [
      { name: '无情月球.epub', type: 'file' },
      { name: '无情月球.pdf', type: 'file' }
    ]
  }
}

describe('isBookLikeTitle 保守形态判定', () => {
  it('共享 helper 命名约定：轻量模块 / index 再导出 / 旧别名是同一实现（禁两份正则）', () => {
    assert.equal(indexIsBookLikeTitle, isBookLikeTitle)
    assert.equal(indexCleanBookQuery, cleanBookQuery)
    assert.equal(inferBookByTitle, isBookLikeTitle)
    assert.equal(cleanBookQueryTitle, cleanBookQuery)
  })

  it('书名号 + epub → true', () => {
    assert.equal(isBookLikeTitle('《无情月球》(epub)'), true)
  })

  it('书名号 + 多格式后缀 → true（生产失败样本）', () => {
    assert.equal(isBookLikeTitle('《无情月球》（azw3+epub+mobi+pdf)'), true)
    assert.equal(isBookLikeTitle('《马铃薯的全球史》（azw3+epub+mobi+pdf)'), true)
  })

  it('书名号 + txt → true', () => {
    assert.equal(isBookLikeTitle('《思虑与风险》.txt'), true)
  })

  it('书名号但无格式标记 → false', () => {
    assert.equal(isBookLikeTitle('《星际穿越》'), false)
  })

  it('普通影视名/带画质后缀 → false', () => {
    assert.equal(isBookLikeTitle('星际穿越 1080p 蓝光'), false)
    assert.equal(isBookLikeTitle('《星际穿越》4K 国英双语'), false)
  })

  it('口径说明：纯 epub 后缀无书名号 → false（宁漏勿误，靠文件树兜底）', () => {
    assert.equal(isBookLikeTitle('无情月球.epub'), false)
  })

  it('空输入不抛错', () => {
    assert.equal(isBookLikeTitle(''), false)
  })
})

describe('cleanBookQuery 搜索词清洗', () => {
  it('剥书名号与格式尾巴，得到干净书名', () => {
    assert.equal(cleanBookQuery('《无情月球》（azw3+epub+mobi+pdf)'), '无情月球')
    assert.equal(cleanBookQuery('《愤怒的天才》.mobi'), '愤怒的天才')
  })

  it('无噪声标题原样保留', () => {
    assert.equal(cleanBookQuery('无情月球'), '无情月球')
  })

  it('清洗后无有效字符返回空串（供存量脚本 no_query 守卫，不回退原始噪声）', () => {
    assert.equal(cleanBookQuery('《》.epub'), '')
  })
})

describe('enrichForIngest 入库分流', () => {
  it('书籍标题走 googlebooks 取封面，TMDB 零调用', async () => {
    const bookMeta = makeMeta('googlebooks', '无情月球')
    providers.googlebooks = stubProvider('googlebooks', 'ok', bookMeta)
    providers.douban = stubProvider('douban', 'ok', makeMeta('douban', '无情月球'))
    stubTmdb(makeMeta('tmdb', '星际穿越'))

    const out = await metaEnrichService.enrichForIngest('《无情月球》（azw3+epub+mobi+pdf)', null)

    assert.equal(out.route, 'book')
    assert.equal(out.source, 'googlebooks')
    assert.equal(out.meta.posterPath, bookMeta.posterPath)
    assert.equal(out.meta.mediaType, 'book')
    assert.deepEqual(calls, ['googlebooks:search:无情月球', 'googlebooks:detail'])
  })

  it('googlebooks 抛错时吞掉降级 douban，不阻塞入库', async () => {
    const doubanMeta = makeMeta('douban', '无情月球')
    providers.googlebooks = stubProvider('googlebooks', 'throw', makeMeta('googlebooks', ''))
    providers.douban = stubProvider('douban', 'ok', doubanMeta)
    stubTmdb(makeMeta('tmdb', '星际穿越'))

    const out = await metaEnrichService.enrichForIngest('《无情月球》(epub)', null)

    assert.equal(out.route, 'book')
    assert.equal(out.source, 'douban')
    assert.equal(out.meta.posterPath, doubanMeta.posterPath)
    assert.deepEqual(calls, [
      'googlebooks:search:无情月球',
      'douban:search:无情月球',
      'douban:detail'
    ])
  })

  it('影视标题仍只走 TMDB，书籍源零调用（行为不变）', async () => {
    const tmdbMeta = makeMeta('tmdb', '星际穿越')
    providers.googlebooks = stubProvider('googlebooks', 'ok', makeMeta('googlebooks', ''))
    providers.douban = stubProvider('douban', 'ok', makeMeta('douban', ''))
    stubTmdb(tmdbMeta)

    const out = await metaEnrichService.enrichForIngest('星际穿越', null)

    assert.equal(out.route, 'tmdb')
    assert.equal(out.meta.title, tmdbMeta.title)
    assert.deepEqual(calls, ['tmdb:enrichByTitle:星际穿越'])
  })

  it('标题无书名号但文件树以电子书为主 → 仍按书分流', async () => {
    const tree = bookTree()
    assert.equal(classifyTree(tree), 'book')
    const bookMeta = makeMeta('googlebooks', '无情月球')
    providers.googlebooks = stubProvider('googlebooks', 'ok', bookMeta)
    providers.douban = stubProvider('douban', 'ok', makeMeta('douban', '无情月球'))
    stubTmdb(makeMeta('tmdb', '星际穿越'))

    const out = await metaEnrichService.enrichForIngest('无情月球', tree)

    assert.equal(out.route, 'book')
    assert.equal(out.source, 'googlebooks')
    assert.deepEqual(calls, ['googlebooks:search:无情月球', 'googlebooks:detail'])
  })

  it('书籍全源查无 → 写 notFound 占位，按书形态落类型（2026-12-09 修正：不再冒充电影/TMDB）', async () => {
    providers.googlebooks = stubProvider('googlebooks', 'empty', makeMeta('googlebooks', ''))
    providers.douban = stubProvider('douban', 'empty', makeMeta('douban', ''))
    stubTmdb(makeMeta('tmdb', '星际穿越'))

    const out = await metaEnrichService.enrichForIngest('《无情月球》（azw3+epub+mobi+pdf)', null)

    assert.equal(out.route, 'book')
    assert.equal(out.source, null)
    assert.equal(out.meta.notFound, true)
    assert.equal(out.meta.tmdbId, 0)
    assert.equal(out.meta.mediaType, 'book')
    // 书型占位不冒充 TMDB 来源（旧口径 source='tmdb' 会让后续按影视源顺序拿书名去搜电影库）
    assert.equal(out.meta.source, undefined)
    assert.equal(out.meta.posterPath, null)
    assert.equal(out.meta.title, '《无情月球》（azw3+epub+mobi+pdf)')
    assert.deepEqual(calls, [
      'googlebooks:search:无情月球',
      'douban:search:无情月球'
    ])
  })
})
