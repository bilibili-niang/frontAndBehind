/**
 * 作品重复卡根治：富化 work 归一到主绑定 e: 条目的判定单测。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/primary-adopt.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { identityKey, shouldAdoptByPrimary, isPlaceholderMeta, findPlaceholderPrimaryToDrop, type PrimaryBinding } from '@/service/Share/shared/primaryAdopt'

const primary: PrimaryBinding = { itemId: 'item-e-232230', title: '诡秘之主', kind: 'tv' }

describe('identityKey 强归一', () => {
  it('剥季词后与主标题一致（诡秘之主 第1季 → 诡秘之主）', () => {
    assert.equal(identityKey('诡秘之主 第1季'), identityKey('诡秘之主'))
  })

  it('剥扩展名与技术词', () => {
    assert.equal(identityKey('诡秘之主.S01E01.1080P.mkv'), identityKey('诡秘之主'))
  })

  it('乱码标题不与干净标题归一（U+FFFD 保留）', () => {
    assert.notEqual(identityKey('澳洲牧\uFFFD\uFFFD姐妹花'), identityKey('澳洲牧场姐妹花'))
  })
})

describe('shouldAdoptByPrimary 同作归一判定', () => {
  it('干净同名 work 归一到主绑定', () => {
    assert.equal(shouldAdoptByPrimary({ title: '诡秘之主', mediaType: 'tv' }, primary, ''), true)
  })

  it('带季词 work 归一到主绑定（生产双卡场景）', () => {
    assert.equal(shouldAdoptByPrimary({ title: '诡秘之主 第1季', mediaType: 'tv' }, primary, ''), true)
    assert.equal(shouldAdoptByPrimary({ title: '诡秘之主 第0季', mediaType: 'tv' }, primary, ''), true)
  })

  it('work 有自身外部 ID 时不归一（应落自己的 e: 键）', () => {
    assert.equal(shouldAdoptByPrimary({ title: '诡秘之主', mediaType: 'tv' }, primary, '999'), false)
  })

  it('kind 不同不归一（合集/跨类型资源保守）', () => {
    assert.equal(shouldAdoptByPrimary({ title: '诡秘之主', mediaType: 'book' }, primary, ''), false)
  })

  it('无主绑定标题时不归一', () => {
    assert.equal(shouldAdoptByPrimary({ title: '诡秘之主', mediaType: 'tv' }, { ...primary, title: '' }, ''), false)
  })

  it('乱码标题不误归一（保留 t: 卡交给自动匹配/人工）', () => {
    assert.equal(
      shouldAdoptByPrimary({ title: '澳洲牧\uFFFD\uFFFD姐妹花', mediaType: 'tv' }, { itemId: 'x', title: '澳洲牧场姐妹花', kind: 'tv' }, ''),
      false
    )
  })

  it('完全不同作品不归一', () => {
    assert.equal(shouldAdoptByPrimary({ title: '三体', mediaType: 'tv' }, primary, ''), false)
  })

  it('互含短侧 <2 字符不归一（防单字误命中）', () => {
    assert.equal(shouldAdoptByPrimary({ title: '诡', mediaType: 'tv' }, primary, ''), false)
  })
})

// === 2026-12-09 首页短剧双卡根治 ===
describe('isPlaceholderMeta 占位判定', () => {
  it('tmdbId=0 / notFound=true / null 均为占位', () => {
    assert.equal(isPlaceholderMeta({ tmdbId: 0 }), true)
    assert.equal(isPlaceholderMeta({ tmdbId: 123, notFound: true }), true)
    assert.equal(isPlaceholderMeta(null), true)
  })
  it('正 tmdbId 且非 notFound 不是占位', () => {
    assert.equal(isPlaceholderMeta({ tmdbId: 999, notFound: false }), false)
  })
})

describe('findPlaceholderPrimaryToDrop 占位脏卡让位判定', () => {
  const dirtyMeta = { tmdbId: 0, notFound: true, title: '78.银翼天使（25集）曾芷莹&范安东2026' }
  it('占位 + 唯一同作 works → 删脏主绑定', () => {
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, [{ title: '银翼天使', mediaType: 'tv' }], 'dirty-item'), 'dirty-item')
  })
  it('真 tmdb 命中不删（正 ID 主绑定不动）', () => {
    assert.equal(findPlaceholderPrimaryToDrop({ tmdbId: 999, title: '银翼天使' }, [{ title: '银翼天使', mediaType: 'tv' }], 'e-item'), null)
  })
  it('works 中作品有自身正 ID 不算候选（应独立成卡）', () => {
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, [{ title: '银翼天使', tmdbId: 123, mediaType: 'tv' }], 'dirty-item'), null)
  })
  it('多候选（两条都同作）不删，合集保守', () => {
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, [{ title: '银翼天使', mediaType: 'tv' }, { title: '银翼天使 第1季', mediaType: 'tv' }], 'dirty-item'), null)
  })
  it('多作品 works（不同作）只有一条同作 → 删脏卡，另一作品保留', () => {
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, [{ title: '银翼天使', mediaType: 'tv' }, { title: '诡宅中介人', mediaType: 'tv' }], 'dirty-item'), 'dirty-item')
  })
  it('标题不同作不删', () => {
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, [{ title: '三体', mediaType: 'tv' }], 'dirty-item'), null)
  })
  it('无 works 不删（5047 个占位资源靠主绑定卡兜底）', () => {
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, [], 'dirty-item'), null)
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, null, 'dirty-item'), null)
  })
  it('无 primaryItemId 不删', () => {
    assert.equal(findPlaceholderPrimaryToDrop(dirtyMeta, [{ title: '银翼天使', mediaType: 'tv' }], null), null)
  })
})
