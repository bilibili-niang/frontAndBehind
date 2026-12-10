/**
 * 条目 LLM 识别并匹配的纯函数单测（.docs/12-10/条目页LLM识别并匹配方案.md）
 *
 * 覆盖两条数据正确性不变量：
 *   1. 目标 groupKey 遵循 e:tmdb:<kind>:<id>:<season>，movie/tv 分 ID 空间，季号保留
 *   2. 升级 patch 只写有值元数据——覆盖式 replaceItemFields 下 TMDB 缺字段不清空条目已有值
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildTargetGroupKey, buildLlmMatchPatch } from '../../../../apps/crossPlatformBackend/src/service/Share/ItemService/ItemLlmMatchJob'

describe('buildTargetGroupKey', () => {
  it('movie 与 tv 同 id 产出不同键（TMDB 两套独立 ID 空间，防串片）', () => {
    const movie = buildTargetGroupKey(4588, 'movie', 0)
    const tv = buildTargetGroupKey(4588, 'tv', 0)
    assert.equal(movie, 'e:tmdb:movie:4588:0')
    assert.equal(tv, 'e:tmdb:tv:4588:0')
    assert.notEqual(movie, tv)
  })

  it('保留原条目的季号（剧集按季出卡，不把 S4 拍平到 S0）', () => {
    assert.equal(buildTargetGroupKey(42009, 'tv', 4), 'e:tmdb:tv:42009:4')
    assert.equal(buildTargetGroupKey(42009, 'tv', 0), 'e:tmdb:tv:42009:0')
  })
})

describe('buildLlmMatchPatch', () => {
  const baseMeta = { title: '星际变种' }
  const tmdbId = 777

  it('身份字段必写：标题/类型/外部ID/状态/置信度一个不少', () => {
    const patch = buildLlmMatchPatch(baseMeta, 'tv', tmdbId, 'X星际变种2026', 0.9)
    assert.equal(patch.title, '星际变种')
    assert.equal(patch.kind, 'tv')
    assert.equal(patch.externalSource, 'tmdb')
    assert.equal(patch.externalId, '777')
    assert.equal(patch.matchStatus, 'matched')
    assert.equal(patch.matchConfidence, 0.9)
    // LLM 置信度为 0 时兜底 0.8
    assert.equal(buildLlmMatchPatch(baseMeta, 'tv', tmdbId, '星际变种', 0).matchConfidence, 0.8)
  })

  it('TMDB 缺字段时已存在的元数据不被清空（patch 里不出现这些键）', () => {
    const patch = buildLlmMatchPatch(baseMeta, 'tv', tmdbId, '星际变种', 0.9)
    for (const key of ['posterPath', 'overview', 'voteAverage', 'year', 'releaseDate', 'originalTitle', 'genres']) {
      assert.equal(key in patch, false, `${key} 不应在 TMDB 缺值时写空`)
    }
  })

  it('TMDB 有值时元数据正常写入', () => {
    const patch = buildLlmMatchPatch(
      {
        title: '星际变种',
        posterPath: '/x.jpg',
        overview: '简介',
        voteAverage: 8.5,
        year: 2026,
        releaseDate: '2026-01-01',
        originalTitle: 'Original',
        genres: ['Sci-Fi', 'Drama']
      },
      'tv', tmdbId, '星际变种', 0.9
    )
    assert.equal(patch.posterPath, '/x.jpg')
    assert.equal(patch.overview, '简介')
    assert.equal(patch.voteAverage, 8.5)
    assert.equal(patch.year, 2026)
    assert.equal(patch.releaseDate, '2026-01-01')
    assert.equal(patch.originalTitle, 'Original')
    assert.deepEqual(patch.genres, ['Sci-Fi', 'Drama'])
  })

  it('voteAverage=0 视为无效不写（防零分覆盖已有评分）', () => {
    const patch = buildLlmMatchPatch({ title: 'X', voteAverage: 0 }, 'movie', 1, 'X', 0.9)
    assert.equal('voteAverage' in patch, false)
  })

  it('TMDB 标题缺失时回退到 LLM query（至少不写空标题）', () => {
    const patch = buildLlmMatchPatch({}, 'movie', 1, '识别出的片名', 0.9)
    assert.equal(patch.title, '识别出的片名')
  })
})
