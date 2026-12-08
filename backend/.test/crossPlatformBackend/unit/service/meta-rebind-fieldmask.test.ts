import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildRebindItemPatch,
  buildRebindAuditAfter,
  shouldPurgeOnRebind,
  type RebindAuditSnapshot
} from '../../../../apps/crossPlatformBackend/src/service/Share/MetaMatchService'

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

const before: RebindAuditSnapshot[] = [
  { shareId: 'a'.repeat(32), title: '原始资源标题', manualMatch: false, metaTitle: '旧片名', metaId: 999 },
  { shareId: 'b'.repeat(32), title: '另一资源', manualMatch: true, metaTitle: null, metaId: null }
]

test('审计 after：tmdbMeta 未勾选时身份字段全部保持原值', () => {
  const after = buildRebindAuditAfter(before, meta, { share: ['year'] }, { overwriteShareTitle: true, manualMatch: true })
  assert.deepEqual(after, before)
})

test('审计 after：勾选 tmdbMeta 才换主绑定身份', () => {
  const after = buildRebindAuditAfter(before, meta, { share: ['tmdbMeta'] }, {})
  assert.equal(after[0].metaTitle, '肖申克的救赎')
  assert.equal(after[0].metaId, 278)
  assert.equal(after[0].title, '原始资源标题')
  assert.equal(after[1].metaId, 278)
})

test('审计 after：覆盖标题/手动匹配需选项+字段勾选双重门控', () => {
  const mask = { share: ['tmdbMeta', 'title', 'manualMatch'] }
  const after = buildRebindAuditAfter(before, meta, mask, { overwriteShareTitle: true, manualMatch: true })
  assert.equal(after[0].title, '肖申克的救赎')
  assert.equal(after[0].manualMatch, true)
  assert.equal(after[1].manualMatch, true)

  const noOption = buildRebindAuditAfter(before, meta, mask, {})
  assert.equal(noOption[0].title, '原始资源标题')
  assert.equal(noOption[0].manualMatch, false)
})

test('审计 after：空 before 返回空数组（零资源边界）', () => {
  assert.deepEqual(buildRebindAuditAfter([], meta, { share: ['tmdbMeta'] }, {}), [])
})

test('审计 after：clearManualMatch 解锁需选项+字段勾选双重门控，且锁定优先', () => {
  const mask = { share: ['tmdbMeta', 'manualMatch'] }
  const cleared = buildRebindAuditAfter(before, meta, mask, { clearManualMatch: true })
  assert.equal(cleared[0].manualMatch, false)
  assert.equal(cleared[1].manualMatch, false)

  const noMask = buildRebindAuditAfter(before, meta, { share: ['tmdbMeta'] }, { clearManualMatch: true })
  assert.equal(noMask[0].manualMatch, false)
  assert.equal(noMask[1].manualMatch, true)

  const both = buildRebindAuditAfter(before, meta, mask, { clearManualMatch: true, manualMatch: true })
  assert.equal(both[0].manualMatch, true)
})

test('purge 门控：换主绑定即使未勾危险项也要摘全旧边（空壳卡修复）', () => {
  assert.equal(shouldPurgeOnRebind(true), true)
  assert.equal(shouldPurgeOnRebind(true, false), true)
})

test('purge 门控：仅改附加字段且不勾危险项时不摘边', () => {
  assert.equal(shouldPurgeOnRebind(false, false), false)
  assert.equal(shouldPurgeOnRebind(false), false)
})

test('purge 门控：显式勾危险项强制摘边（兼容旧语义）', () => {
  assert.equal(shouldPurgeOnRebind(false, true), true)
  assert.equal(shouldPurgeOnRebind(true, true), true)
})
