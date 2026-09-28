/**
 * enrichByTitle 首选命中相似度守卫单测（2026-09-29「黄海」错配修复）
 *
 * 背景：TMDB 搜索按 popularity 混排，「黄海」(2010 电影) 的搜索首位被
 * 《黄金神威：北海道刺青囚人争奪編》(tv 2024，字沾边+热门) 压过，
 * 旧逻辑纯比 popularity 采信 tv 首位 → 错绑 tmdb:259882、条目挂黄金神威海报。
 *
 * 覆盖：
 *   - guardFirstHitByTitle 纯函数：黄海拒绝 / 正常同名放行 / 跨语言原名命中 /
 *     副标题包含放行 / 双不过线拒绝 / 纯符号 query 维持旧行为
 *   - enrichByTitle 集成（mock tmdbGet）：popularity 低的同名 movie 胜出（修复回归）、
 *     双候选全被拒时落 notFound、详情请求打到守卫选中的类型
 */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { guardFirstHitByTitle, tmdbMetaService } from '@/service/Share/TmdbMetaService/index'
import { metaCacheService } from '@/service/Share/MetaCacheService'
import type { TmdbSearchItem } from '@/service/Share/TmdbMetaService/index'

// ---- 恢复黄海现场的两个真实候选形态（id 用假值，字段形态照抄 TMDB zh-CN 响应） ----

const HUANGHAI_MOVIE: TmdbSearchItem = {
  id: 900001,
  title: '黄海',
  original_title: '황해',
  popularity: 5.2,
  release_date: '2010-12-22'
}
const GOLDEN_KAMUY_TV: TmdbSearchItem = {
  id: 259882,
  title: '黄金神威：北海道刺青囚犯争夺篇',
  original_name: 'ゴールデンカムイ ―北海道刺青囚人争奪編―',
  popularity: 42.7,
  first_air_date: '2024-10-06'
}

// ---- guardFirstHitByTitle 纯函数 ----

test('守卫：黄海 vs 黄金神威——字沾边热门剧被拒绝（错配根因回归）', () => {
  assert.equal(guardFirstHitByTitle('黄海', GOLDEN_KAMUY_TV), null)
})

test('守卫：同名候选直接放行（zh 精确相等）', () => {
  assert.equal(guardFirstHitByTitle('黄海', HUANGHAI_MOVIE), HUANGHAI_MOVIE)
})

test('守卫：跨语言查询靠原始标题命中（Breaking Bad↔绝命毒师不误杀）', () => {
  const item: TmdbSearchItem = {
    id: 1396,
    title: '绝命毒师',
    original_name: 'Breaking Bad',
    popularity: 30
  }
  assert.equal(guardFirstHitByTitle('Breaking Bad', item), item)
})

test('守卫：副标题包含关系放行（鬼灭之刃↔鬼灭之刃 无限城篇）', () => {
  const item: TmdbSearchItem = { id: 1, title: '鬼灭之刃 无限城篇', popularity: 10 }
  assert.equal(guardFirstHitByTitle('鬼灭之刃', item), item)
})

test('守卫：dice 过线放行（拼写变体，非包含关系）', () => {
  const item: TmdbSearchItem = { id: 1, title: 'Interstelar', popularity: 10 }
  assert.equal(guardFirstHitByTitle('Interstellar', item), item)
})

test('守卫：双字段全不过线拒绝（无关热门条目）', () => {
  const item: TmdbSearchItem = {
    id: 2,
    title: '初音岛',
    original_name: 'D.C.～ダ・カーポ～',
    popularity: 99
  }
  assert.equal(guardFirstHitByTitle('债务人的妻子', item), null)
})

test('守卫：空候选返回 null；纯符号 query 维持旧行为放行', () => {
  assert.equal(guardFirstHitByTitle('黄海', null), null)
  const item: TmdbSearchItem = { id: 3, title: 'whatever', popularity: 1 }
  assert.equal(guardFirstHitByTitle('!!!', item), item)
})

// ---- enrichByTitle 集成（mock tmdbGet 与持久缓存） ----

type GetCall = { path: string; query?: string }

function mockTmdb(scene: 'huanghai' | 'allRejected') {
  const calls: GetCall[] = []
  ;(tmdbMetaService as any).tmdbGet = async (apiPath: string, params: Record<string, string> = {}) => {
    calls.push({ path: apiPath, query: params.query })
    if (apiPath === '/3/search/movie') {
      return {
        results: [scene === 'huanghai' ? HUANGHAI_MOVIE : GOLDEN_KAMUY_TV]
      }
    }
    if (apiPath === '/3/search/tv') {
      return { results: [GOLDEN_KAMUY_TV] }
    }
    if (apiPath === '/3/movie/900001') {
      return {
        id: 900001,
        title: '黄海',
        original_title: '황해',
        release_date: '2010-12-22',
        poster_path: '/huanghai.jpg',
        overview: '韩国黑帮片',
        vote_average: 7.5,
        genres: [{ id: 53, name: '惊悚' }]
      }
    }
    throw new Error(`unexpected tmdbGet path: ${apiPath}`)
  }
  return calls
}

test.beforeEach(() => {
  ;(metaCacheService as any).get = async () => null
  ;(metaCacheService as any).put = async () => undefined
  ;(tmdbMetaService as any).cache.clear()
  ;(tmdbMetaService as any).failCache.clear()
  ;(tmdbMetaService as any).inflight.clear()
})

test('集成：黄海修复回归——popularity 低的同名 movie 胜出，详情打到 /3/movie/:id', async () => {
  const calls = mockTmdb('huanghai')
  const meta = await tmdbMetaService.enrichByTitle('黄海')
  assert.equal(meta.tmdbId, 900001)
  assert.equal(meta.mediaType, 'movie')
  assert.equal(meta.title, '黄海')
  assert.equal(meta.year, 2010)
  // 详情请求必须命中守卫选中的 movie 类型（旧逻辑会打 /3/tv/259882）
  assert.ok(calls.some(c => c.path === '/3/movie/900001'), `calls=${JSON.stringify(calls)}`)
})

test('集成：双候选全被守卫拒绝 → notFound 落库形态（tmdbId=0）', async () => {
  mockTmdb('allRejected')
  const meta = await tmdbMetaService.enrichByTitle('黄海')
  assert.equal(meta.tmdbId, 0)
  assert.equal(meta.notFound, true)
  assert.equal(meta.title, '黄海')
})
