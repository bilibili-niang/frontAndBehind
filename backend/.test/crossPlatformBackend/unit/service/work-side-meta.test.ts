/**
 * 作品详情页副信息单测（2026-12-10）
 * 覆盖：分类归一（TMDB 中文/英文/脏标签）、副信息跨条目择优、演职员/片长/语言读取。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeGenresForDisplay } from '@/service/Share/shared/genreDisplay'
import { pickWorkSideMeta } from '@/service/Share/ShareService/workCards'

test('normalizeGenresForDisplay：TMDB 中文标准类目原样保留', () => {
  const r = normalizeGenresForDisplay(['科幻', '冒险', '纪录'], 'movie')
  assert.deepEqual(r.genres, ['科幻', '冒险', '纪录'])
  assert.deepEqual(r.genreTags, [])
})

test('normalizeGenresForDisplay：英文类目翻译成中文标准名', () => {
  const r = normalizeGenresForDisplay(['War & Politics', 'Sci-Fi & Fantasy', 'Action'], 'tv')
  assert.deepEqual(r.genres, ['战争政治', '科幻奇幻', '动作'])
})

test('normalizeGenresForDisplay：bangumi 标签进 genreTags，平台/年份噪声丢弃', () => {
  const r = normalizeGenresForDisplay(['电影', 'Netflix', '2024', '漫画改', '吉卜力', '科幻'], 'movie')
  assert.deepEqual(r.genres, ['科幻'])
  // 电影/美剧这类粗类型词不算事件噪声，保留在 tags 里由前端决定是否展示
  assert.deepEqual(r.genreTags, ['电影', '漫画改', '吉卜力'])
})

test('normalizeGenresForDisplay：游戏不做影视归一（RPG/Strategy 原样）', () => {
  const r = normalizeGenresForDisplay(['RPG', 'Strategy', 'Adventure'], 'game')
  assert.deepEqual(r.genres, ['RPG', 'Strategy', 'Adventure'])
  assert.deepEqual(r.genreTags, [])
})

test('normalizeGenresForDisplay：去重保序，空值安全', () => {
  const r = normalizeGenresForDisplay(['科幻', 'Science Fiction', '', null], 'movie')
  assert.deepEqual(r.genres, ['科幻'])
  assert.deepEqual(normalizeGenresForDisplay(null, 'movie'), { genres: [], genreTags: [] })
})

test('pickWorkSideMeta：跨条目取首个非空值（某一季缺字段不整页空白）', () => {
  const a = { genres: [], originCountries: null, releaseDate: null, extraMeta: null } // 季 1 缺
  const b = {
    genres: ['科幻', 'Netflix'],
    originCountries: ['US'],
    releaseDate: '2024-01-01',
    extraMeta: { runtime: 120, spokenLanguages: ['英语'], collectionName: '系列' }
  }
  const r = pickWorkSideMeta([a, b], a, 'tv')
  assert.deepEqual(r.genres, ['科幻'])
  assert.deepEqual(r.originCountries, ['US'])
  assert.equal(r.releaseDate, '2024-01-01')
  assert.equal(r.runtime, 120)
  assert.deepEqual(r.spokenLanguages, ['英语'])
  assert.equal(r.collectionName, '系列')
})

test('pickWorkSideMeta：演职员优先代表条目，缺则回退其他作品项', () => {
  const credits = { cast: [{ id: 1, name: '演员甲', character: '主角', profilePath: '/a.jpg', order: 0 }], crew: [] }
  const rep = { extraMeta: { runtime: 100 } }
  const other = { extraMeta: { credits } }
  const r = pickWorkSideMeta([other], rep, 'movie')
  assert.deepEqual(r.credits, credits)
  assert.equal(r.runtime, 100)
  assert.equal(pickWorkSideMeta([], null, 'movie').credits, null)
})

// ============ TMDB 详情映射（演职员/片长/语言）============

import { tmdbDetailToMeta } from '@/service/Share/TmdbMetaService/mapping'

test('tmdbDetailToMeta：movie 详情带 credits/runtime/languages', () => {
  const meta = tmdbDetailToMeta({
    id: 1,
    title: '流浪地球',
    release_date: '2019-02-05',
    runtime: 125,
    original_language: 'zh',
    spoken_languages: [{ iso_639_1: 'zh', name: '汉语普通话', english_name: 'Mandarin' }],
    genres: [{ id: 878, name: '科幻' }],
    credits: {
      cast: [
        { id: 11, name: '吴京', character: '刘培强', profile_path: '/wj.jpg', order: 0 },
        { id: 12, name: '屈楚萧', character: '刘启', profile_path: null, order: 1 }
      ],
      crew: [
        { id: 21, name: '郭帆', job: 'Director', department: 'Directing', profile_path: '/gf.jpg' },
        { id: 22, name: '刘慈欣', job: 'Original Story', department: 'Writing', profile_path: null },
        { id: 23, name: '某制片', job: 'Producer', department: 'Production', profile_path: null }
      ]
    }
  } as any, 'movie')
  assert.equal(meta.runtime, 125)
  assert.deepEqual(meta.spokenLanguages, ['汉语普通话'])
  assert.equal(meta.originalLanguage, 'zh')
  assert.equal(meta.credits?.cast.length, 2)
  assert.equal(meta.credits?.cast[0].character, '刘培强')
  // 关键岗位保留、非关键岗位（Original Story 不在白名单）过滤掉
  assert.deepEqual(meta.credits?.crew.map((c) => c.job), ['Director', 'Producer'])
})

test('tmdbDetailToMeta：tv 优先 aggregate_credits（全季聚合），片长取单集时长', () => {
  const meta = tmdbDetailToMeta({
    id: 2,
    name: '某剧',
    first_air_date: '2024-01-01',
    episode_run_time: [45],
    credits: { cast: [{ id: 99, name: '最后一季演员', character: 'x', order: 0 }], crew: [] },
    aggregate_credits: {
      cast: [
        { id: 1, name: '主角甲', profile_path: '/a.jpg', order: 0, roles: [{ character: '张三', episode_count: 20 }] },
        { id: 2, name: '主角乙', profile_path: null, order: 1, roles: [{ character: '李四', episode_count: 18 }] }
      ],
      crew: [{ id: 3, name: '导演甲', job: 'Director', department: 'Directing', profile_path: null }]
    }
  } as any, 'tv')
  assert.equal(meta.runtime, 45)
  assert.equal(meta.credits?.cast.length, 2)
  assert.equal(meta.credits?.cast[0].character, '张三')
  assert.equal(meta.credits?.crew[0].name, '导演甲')
})

test('tmdbDetailToMeta：无 credits 时 credits 为 null（老缓存/基础详情兼容）', () => {
  const meta = tmdbDetailToMeta({ id: 3, title: '无演职员', genres: [] } as any, 'movie')
  assert.equal(meta.credits, null)
  assert.equal(meta.runtime, null)
  assert.equal(meta.spokenLanguages, null)
})

// ============ 多源原生演职员适配（B 方案）============

import { mapJob, parseRuntimeText, splitMultiValue, buildCredits, isCompanyRelation } from '@/service/Share/MetaProvider/creditAdapter'

test('mapJob：Bangumi 中文岗位/AniList 英文岗位都归一到内部 token', () => {
  assert.deepEqual(mapJob('bangumi', '导演'), { job: 'Director', department: 'Directing' })
  assert.deepEqual(mapJob('bangumi', '脚本'), { job: 'Screenplay', department: 'Writing' })
  assert.deepEqual(mapJob('anilist', 'Music'), { job: 'Original Music Composer', department: 'Sound' })
  // 未知岗位原样保留、department 兜底 Crew（不发散丢信息）
  assert.deepEqual(mapJob('bangumi', '某冷门岗位'), { job: '某冷门岗位', department: 'Crew' })
})

test('isCompanyRelation：制作公司不算自然人不进职员表', () => {
  assert.equal(isCompanyRelation('动画制作'), true)
  assert.equal(isCompanyRelation('导演'), false)
})

test('parseRuntimeText：分钟/小时/时:分/无法解析', () => {
  assert.equal(parseRuntimeText('24分钟'), 24)
  assert.equal(parseRuntimeText('1小时30分钟'), 90)
  assert.equal(parseRuntimeText('115 分钟'), 115)
  assert.equal(parseRuntimeText('2:05'), 125)
  assert.equal(parseRuntimeText(''), null)
  assert.equal(parseRuntimeText('TV'), null)
})

test('splitMultiValue：中英分隔符都拆，去重', () => {
  assert.deepEqual(splitMultiValue('汉语普通话、英语'), ['汉语普通话', '英语'])
  assert.deepEqual(splitMultiValue('日语/英语'), ['日语', '英语'])
  assert.deepEqual(splitMultiValue(null), [])
})

test('buildCredits：空组返回 null，非空截断上限', () => {
  assert.equal(buildCredits([], []), null)
  const cast = Array.from({ length: 50 }, (_, i) => ({ id: i, name: `演员${i}`, character: '', profilePath: null, order: i }))
  const credits = buildCredits(cast, [])
  assert.equal(credits?.cast.length, 40)
})
