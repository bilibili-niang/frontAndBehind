import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildRebindItemPatch } from '../../../../apps/crossPlatformBackend/src/service/Share/MetaMatchService'

const meta = {
  tmdbId: 278,
  source: 'tmdb',
  mediaType: 'movie',
  title: '肖申克的救赎',
  originalTitle: 'The Shawshank Redemption',
  year: 1994,
  releaseDate: '1994-09-10',
  posterPath: '/poster.jpg',
  overview: '简介',
  voteAverage: 9.7,
  genres: ['剧情']
} as any

test('fieldMask 只写勾选字段：未勾字段完全不出现在 patch 中', () => {
  const patch = buildRebindItemPatch(meta, ['year', 'posterPath'])
  assert.deepEqual(Object.keys(patch).sort(), ['posterPath', 'year'])
  assert.equal(patch.year, 1994)
  assert.equal(patch.posterPath, '/poster.jpg')
})

test('空 fieldMask 不产生任何写入', () => {
  assert.deepEqual(buildRebindItemPatch(meta, []), {})
})

test('键字段 patch 按 item 口径派生（game → rawg，tmdbId → externalId）', () => {
  const patch = buildRebindItemPatch(meta, ['title', 'kind', 'externalSource', 'externalId', 'matchStatus'])
  assert.equal(patch.title, '肖申克的救赎')
  assert.equal(patch.kind, 'movie')
  assert.equal(patch.externalSource, 'tmdb')
  assert.equal(patch.externalId, '278')
  assert.equal(patch.matchStatus, 'matched')

  const gamePatch = buildRebindItemPatch(
    { ...meta, source: 'game', mediaType: 'game' } as any,
    ['externalSource', 'kind']
  )
  assert.equal(gamePatch.externalSource, 'rawg')
  assert.equal(gamePatch.kind, 'game')
})

test('空值字段显式写 null（覆盖语义区别于 resolveItem 的仅补 null）', () => {
  const patch = buildRebindItemPatch({ ...meta, overview: null, genres: undefined } as any, ['overview', 'genres'])
  assert.equal(patch.overview, null)
  assert.equal(patch.genres, null)
})
