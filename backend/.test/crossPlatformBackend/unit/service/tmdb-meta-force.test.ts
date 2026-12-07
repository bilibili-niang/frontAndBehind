/**
 * enrichByTitle force 强制回源单测（2026-12-07 缓存污染治理）
 *
 * 覆盖：
 *   ① 默认（force=false）：进程内 LRU 命中直接返回，不查持久缓存、不打 API
 *   ② 默认：进程内未命中但持久缓存命中 → 返回缓存 meta，不打 API
 *   ③ force=true：绕过进程内 LRU + 持久缓存，失效旧键，回源拿实时首位并覆盖写回
 *   ④ force=true：即便进程内有旧错配 meta，也拿实时正确结果（F废世界→废柴的世界 回归）
 *   ⑤ force 失效的 key 与 metaCacheKeys.query 口径一致（trim+小写+去空白）
 *
 * 手法：patch TmdbMetaService 单例的 tmdbGet + metaCacheService 的 get/put/invalidate；
 *      guardFirstHitByTitle 用真实实现（首位标题含查询词必过守卫）。零真实网络/DB。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/tmdb-meta-force.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import TmdbMetaService, { pickBestSearchHit } from '@/service/Share/TmdbMetaService'
import { metaCacheService, metaCacheKeys } from '@/service/Share/MetaCacheService'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => { obj[key] = original }
}

/** 构造一条 meta（指定 tmdbId/title/year） */
function meta(tmdbId: number, title: string, year: number) {
  return {
    tmdbId, source: 'tmdb', mediaType: 'movie', title, originalTitle: null,
    releaseDate: `${year}-01-01`, year, posterPath: null, backdropPath: null,
    overview: '', voteAverage: null, genres: [], retrievedAt: new Date().toISOString()
  } as any
}

/** 装一套可控依赖：dbCache/失效记录/API 打点；searchTop 为回源首位标题 */
function setup(svc: TmdbMetaService, dbMeta: any, searchTitle: string, searchId: number) {
  let apiCalls = 0
  const invalidated: string[] = []
  const puts: Array<{ key: string; meta: any }> = []
  const undos = [
    patch(svc as any, 'tmdbGet', async (path: string) => {
      apiCalls++
      if (path === '/3/search/movie') return { results: [{ id: searchId, title: searchTitle, popularity: 10 }] }
      if (path === '/3/search/tv') return { results: [] }
      if (path.startsWith('/3/movie/')) return { id: searchId, title: searchTitle, release_date: '2025-01-01' }
      return {}
    }),
    patch(metaCacheService, 'get', async () => dbMeta),
    patch(metaCacheService, 'put', async (source: string, key: string, _mt: string, m: any) => { puts.push({ key, meta: m }) }),
    patch(metaCacheService, 'invalidate', async (source: string, key: string) => { invalidated.push(key) })
  ]
  return {
    apiCalls: () => apiCalls,
    invalidated,
    puts,
    restore: () => undos.reverse().forEach(u => u())
  }
}

test('默认：进程内 LRU 命中直接返回，不查持久缓存不打 API', async () => {
  const svc = new TmdbMetaService()
  const s = setup(svc, null, '实时片名', 999)
  const cached = meta(111, '缓存片名', 2020)
  ;(svc as any).cache.set('钢铁侠', cached)
  try {
    const got = await svc.enrichByTitle('钢铁侠')
    assert.equal(got.tmdbId, 111)
    assert.equal(s.apiCalls(), 0, '不应打 API')
    assert.equal(s.invalidated.length, 0)
  } finally {
    ;(svc as any).cache.clear()
    s.restore()
  }
})

test('默认：进程内未命中但持久缓存命中 → 返回缓存 meta 不打 API', async () => {
  const svc = new TmdbMetaService()
  const s = setup(svc, meta(222, '缓存片名', 2020), '实时片名', 999)
  try {
    const got = await svc.enrichByTitle('独行侠')
    assert.equal(got.tmdbId, 222)
    assert.equal(s.apiCalls(), 0, '不应打 API')
  } finally {
    ;(svc as any).cache.clear()
    s.restore()
  }
})

test('force：绕过两级缓存、失效旧键、回源拿实时结果并覆盖写回', async () => {
  const svc = new TmdbMetaService()
  const s = setup(svc, meta(28625, '废柴的世界', 1999), '废世界', 1170215)
  ;(svc as any).cache.set('废世界', meta(28625, '废柴的世界', 1999))
  try {
    const got = await svc.enrichByTitle('废世界', true)
    assert.equal(got.tmdbId, 1170215, '应拿实时首位正确 id')
    assert.equal(got.title, '废世界')
    assert.ok(s.apiCalls() >= 2, '应回源搜索')
    assert.deepEqual(s.invalidated, [metaCacheKeys.query('废世界')], '应失效旧缓存键')
    assert.equal(s.puts.length, 1, '应覆盖写回一条')
    assert.equal(s.puts[0].meta.tmdbId, 1170215)
  } finally {
    ;(svc as any).cache.clear()
    s.restore()
  }
})

test('force：进程内旧错配存在时仍拿实时正确结果（F废世界回归）', async () => {
  const svc = new TmdbMetaService()
  const s = setup(svc, meta(28625, '废柴的世界', 1999), '废世界', 1170215)
  ;(svc as any).cache.set('废世界', meta(28625, '废柴的世界', 1999))
  try {
    const got = await svc.enrichByTitle('废世界', true)
    assert.notEqual(got.tmdbId, 28625, '不得返回进程内旧错配')
    assert.equal(got.tmdbId, 1170215)
    assert.equal((svc as any).cache.get('废世界').tmdbId, 1170215, '进程内缓存应被实时结果刷新')
  } finally {
    ;(svc as any).cache.clear()
    s.restore()
  }
})

test('force：失效键口径与 metaCacheKeys.query 一致（trim+小写+去空白）', async () => {
  const svc = new TmdbMetaService()
  const s = setup(svc, null, 'Terminator', 218)
  try {
    await svc.enrichByTitle('  Terminator  2 ', true)
    assert.deepEqual(s.invalidated, [metaCacheKeys.query('Terminator 2')])
  } finally {
    ;(svc as any).cache.clear()
    s.restore()
  }
})

// ===== 选优：标题精确匹配优先于 popularity（2026-12-07 废世界错配）=====

test('pickBestSearchHit：movie 精确 / tv 模糊 → 选 movie（废世界 vs 废柴的世界）', () => {
  const movie: any = { id: 1170215, title: '废世界 2025', popularity: 5 }
  const tv: any = { id: 28625, name: '废柴的世界', popularity: 999 }
  const got = pickBestSearchHit('废世界', movie, tv)
  assert.equal(got?.type, 'movie', '精确同名应压过高 popularity 的包含匹配')
  assert.equal(got?.item.id, 1170215)
})

test('pickBestSearchHit：tv 精确 / movie 模糊 → 选 tv', () => {
  const movie: any = { id: 1, title: '功夫熊猫传奇', popularity: 999 }
  const tv: any = { id: 2, name: '功夫熊猫', popularity: 3 }
  const got = pickBestSearchHit('功夫熊猫', movie, tv)
  assert.equal(got?.type, 'tv')
  assert.equal(got?.item.id, 2)
})

test('pickBestSearchHit：两侧都精确 → 回退 popularity', () => {
  const movie: any = { id: 1, title: '钢铁侠', popularity: 10 }
  const tv: any = { id: 2, name: '钢铁侠', popularity: 20 }
  const got = pickBestSearchHit('钢铁侠', movie, tv)
  assert.equal(got?.type, 'tv')
})

test('pickBestSearchHit：两侧都不精确 → 回退 popularity', () => {
  const movie: any = { id: 1, title: ' foo bar ', popularity: 10 }
  const tv: any = { id: 2, name: 'baz qux', popularity: 20 }
  const got = pickBestSearchHit('zzz', movie, tv)
  assert.equal(got?.type, 'tv')
})

test('pickBestSearchHit：单侧存在直接返回该侧', () => {
  const movie: any = { id: 1, title: '独行侠', popularity: 1 }
  assert.equal(pickBestSearchHit('独行侠', movie, null)?.type, 'movie')
  const tv: any = { id: 2, name: '独行侠', popularity: 1 }
  assert.equal(pickBestSearchHit('独行侠', null, tv)?.type, 'tv')
  assert.equal(pickBestSearchHit('独行侠', null, null), null)
})
