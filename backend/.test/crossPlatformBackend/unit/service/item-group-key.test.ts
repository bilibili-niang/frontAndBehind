/**
 * itemGroupKey 纯函数单测：mediatype 纳入 e: 键，修复 TMDB movie/tv 同 id 碰撞。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/item-group-key.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  itemGroupKey,
  workKeyOfGroupKey,
  parseItemGroupKey
} from '@/service/Share/shared/itemGroupKey'

describe('itemGroupKey e: 键纳入 mediaType', () => {
  it('movie/tv 同 id 不再碰撞（TMDB 双 ID 空间）', () => {
    const movie = itemGroupKey({ title: '色·戒', kind: 'movie', externalSource: 'tmdb', externalId: '4588', seasonNumber: 0 })
    const tv = itemGroupKey({ title: '急诊室的故事 第 1 季', kind: 'tv', externalSource: 'tmdb', externalId: '4588', seasonNumber: 1 })
    assert.equal(movie, 'e:tmdb:movie:4588:0')
    assert.equal(tv, 'e:tmdb:tv:4588:1')
    assert.notEqual(movie, tv)
    assert.notEqual(workKeyOfGroupKey(movie), workKeyOfGroupKey(tv))
  })

  it('同 kind 多季仍归同一 workKey', () => {
    const s1 = itemGroupKey({ title: '行尸走肉 第 1 季', kind: 'tv', externalSource: 'tmdb', externalId: '1402', seasonNumber: 1 })
    const s2 = itemGroupKey({ title: '行尸走肉 第 2 季', kind: 'tv', externalSource: 'tmdb', externalId: '1402', seasonNumber: 2 })
    assert.equal(workKeyOfGroupKey(s1), 'e:tmdb:tv:1402')
    assert.equal(workKeyOfGroupKey(s2), 'e:tmdb:tv:1402')
  })

  it('所有外部源都带 kind（堵住其他源潜在同 id）', () => {
    for (const source of ['tmdb', 'rawg', 'bangumi', 'anilist', 'douban', 'youku', 'custom']) {
      const key = itemGroupKey({ title: 'x', kind: 'tv', externalSource: source, externalId: '1', seasonNumber: 0 })
      assert.ok(key.startsWith(`e:${source}:tv:1:`), `${source}: ${key}`)
    }
  })

  it('t: 标题键保持不变（本就含 kind）', () => {
    assert.equal(
      itemGroupKey({ title: '绝命毒师', kind: 'tv', externalSource: 'none', externalId: '', seasonNumber: 2 }),
      't:绝命毒师:tv:2'
    )
  })

  it('列宽不超 191', () => {
    const key = itemGroupKey({ title: 'x', kind: 'software', externalSource: 'googlebooks', externalId: 'a'.repeat(64), seasonNumber: 11 })
    assert.ok(key.length <= 191, `key length ${key.length}`)
  })
})

describe('workKeyOfGroupKey 双格式', () => {
  it('新格式剥末段季号', () => {
    assert.equal(workKeyOfGroupKey('e:tmdb:tv:61374:1'), 'e:tmdb:tv:61374')
    assert.equal(workKeyOfGroupKey('e:tmdb:movie:15:0'), 'e:tmdb:movie:15')
  })

  it('旧格式仍可解析（迁移期/旧 URL）', () => {
    assert.equal(workKeyOfGroupKey('e:tmdb:1402:1'), 'e:tmdb:1402')
    assert.equal(workKeyOfGroupKey('t:绝命毒师:tv:2'), 't:绝命毒师:tv')
  })

  it('非法键返回 null', () => {
    assert.equal(workKeyOfGroupKey(''), null)
    assert.equal(workKeyOfGroupKey('garbage'), null)
    assert.equal(workKeyOfGroupKey('e:tmdb'), null)
  })
})

describe('parseItemGroupKey 新旧格式', () => {
  it('解析新 5 段 e: 键', () => {
    assert.deepEqual(parseItemGroupKey('e:tmdb:tv:61374:1'), {
      source: 'tmdb', kind: 'tv', externalId: '61374', season: 1
    })
  })

  it('解析旧 4 段 e: 键（kind 缺省）', () => {
    assert.deepEqual(parseItemGroupKey('e:tmdb:61374:1'), {
      source: 'tmdb', kind: undefined, externalId: '61374', season: 1
    })
  })

  it('解析 t: 键', () => {
    assert.deepEqual(parseItemGroupKey('t:绝命毒师:tv:2'), {
      title: '绝命毒师', kind: 'tv', season: 2
    })
  })
})
