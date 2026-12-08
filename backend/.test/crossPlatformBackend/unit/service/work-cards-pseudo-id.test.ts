/**
 * 作品卡伪 ID 准入单测（2026-12-08 短剧标题衔接）。
 * aggregateWorkRows 默认只接受正 TMDB ID；额外放行「回填的 tv 规则短剧」伪 ID
 * （负数 + mediaType=tv + source=rule + contentTypeSource=code）。
 * 历史 movie 课件/非影视伪 ID、source=tmdb 的历史 tv 伪 ID 必须继续被挡（M5-3 防回潮）。
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { aggregateWorkRows } from '@/service/Share/ShareService/workCards'

type Film = {
  shareId: string; tmdbId: number; seasonNumber: number; title: string
  originalTitle: string | null; genres: string[] | null; originCountries: string[] | null
  posterPath: string | null; year: number | null; voteAverage: number | null
  mediaType?: string; source?: string | null; contentTypeSource?: string | null
}

const share = (id: string, title = '资源标题') => ({
  id, title, platform: 'quark', extractCode: null, linkStatus: 1, linkCheckedAt: null,
  viewCount: 10, createdAt: '2026-12-08T00:00:00.000Z', fileCountPath: null, totalSizePath: null
})

const film = (over: Partial<Film> = {}): Film => ({
  shareId: 's1', tmdbId: 123, seasonNumber: 0, title: '正式剧名',
  originalTitle: null, genres: null, originCountries: null, posterPath: null,
  year: 2020, voteAverage: 8, mediaType: 'tv', source: 'tmdb', contentTypeSource: null,
  ...over
})

function metaOf(films: Film[]) {
  const rows = films.map(f => ({ ...share(f.shareId), filmTmdbId: f.tmdbId, filmSeason: f.seasonNumber, filmTitle: f.title, filmOriginalTitle: f.originalTitle, filmGenres: f.genres, filmCountries: f.originCountries, filmPoster: f.posterPath, filmYear: f.year, filmVote: f.voteAverage, filmMediaType: f.mediaType ?? null, filmSource: f.source ?? null, filmContentTypeSource: f.contentTypeSource ?? null }))
  const { list } = aggregateWorkRows(rows as any)
  return list[0]?.group?.meta ?? null
}

describe('aggregateWorkRows 伪 ID 准入', () => {
  it('正 TMDB ID 正常进作品卡（行为不变）', () => {
    const meta = metaOf([film({ tmdbId: 123, title: '正式剧名' })])
    assert.ok(meta)
    assert.equal(meta.title, '正式剧名')
    assert.equal(meta.tmdbId, 123)
  })

  it('回填短剧伪 ID（tv + rule + code）进作品卡，端出干净 film.title', () => {
    const meta = metaOf([film({
      tmdbId: -1862, title: '银翼天使', mediaType: 'tv', source: 'rule', contentTypeSource: 'code'
    })])
    assert.ok(meta)
    assert.equal(meta.title, '银翼天使')
    assert.equal(meta.tmdbId, -1862)
  })

  it('movie 课件伪 ID 被挡（M5-3 垃圾边不回潮）', () => {
    const meta = metaOf([film({
      tmdbId: -18, title: '匆匆 课件', mediaType: 'movie', source: 'rule', contentTypeSource: 'code'
    })])
    assert.equal(meta, null)
  })

  it('非影视伪 ID（book/software）被挡', () => {
    for (const mediaType of ['book', 'software', 'comic', 'music']) {
      const meta = metaOf([film({ tmdbId: -100, title: '某非影视', mediaType, source: 'rule', contentTypeSource: 'code' })])
      assert.equal(meta, null, mediaType)
    }
  })

  it('历史 tv 伪 ID（source=tmdb）被挡，保持旧行为', () => {
    const meta = metaOf([film({
      tmdbId: -1, title: '新世纪福音战士系列', mediaType: 'tv', source: 'tmdb', contentTypeSource: 'rule'
    })])
    assert.equal(meta, null)
  })

  it('同剧多条短剧伪 ID 按剧分组，不混淆', () => {
    const films = [
      film({ shareId: 's1', tmdbId: -1862, title: '银翼天使', mediaType: 'tv', source: 'rule', contentTypeSource: 'code' }),
      film({ shareId: 's2', tmdbId: -1862, title: '银翼天使', mediaType: 'tv', source: 'rule', contentTypeSource: 'code' })
    ]
    const rows = films.map(f => ({ ...share(f.shareId), filmTmdbId: f.tmdbId, filmSeason: 0, filmTitle: f.title, filmOriginalTitle: null, filmGenres: null, filmCountries: null, filmPoster: null, filmYear: null, filmVote: null, filmMediaType: f.mediaType, filmSource: f.source, filmContentTypeSource: f.contentTypeSource }))
    const { list } = aggregateWorkRows(rows as any)
    assert.equal(list.length, 1, '同剧两个资源应合并为一张作品卡')
    assert.equal(list[0].versionCount, 2)
    assert.equal(list[0].group.meta.title, '银翼天使')
  })
})
