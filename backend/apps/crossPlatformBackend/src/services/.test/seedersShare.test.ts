/**
 * Share 业务域 seeder 数据完整性测试
 *
 * Story: 1.1-db-migration (Task 4 验证)
 * 范围：8 个分类 + 10 个标签 数据完整性
 *
 * 运行：node --test src/services/.test/seedersShare.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { SHARE_CATEGORIES } from '../../seeders/2026-07-17-001-share-categories'
import { SHARE_TAGS } from '../../seeders/2026-07-17-001-share-tags'

describe('SHARE_CATEGORIES seed 数据', () => {
  it('应有 8 个分类', () => {
    assert.equal(SHARE_CATEGORIES.length, 8)
  })

  it('slug 应唯一', () => {
    const slugs = SHARE_CATEGORIES.map(c => c.slug)
    assert.equal(new Set(slugs).size, slugs.length, 'slug 应唯一')
  })

  it('order 应升序且无重复', () => {
    const orders = SHARE_CATEGORIES.map(c => c.order).sort((a, b) => a - b)
    const uniqueOrders = [...new Set(orders)]
    assert.deepEqual(orders, uniqueOrders, 'order 应唯一')
  })

  it('应包含 PRD §3.3.1 要求的分类', () => {
    const names = SHARE_CATEGORIES.map(c => c.name)
    assert.ok(names.includes('电影'))
    assert.ok(names.includes('剧集'))
    assert.ok(names.includes('动漫'))
    assert.ok(names.includes('纪录片'))
    assert.ok(names.includes('综艺'))
    assert.ok(names.includes('软件'))
    assert.ok(names.includes('教程'))
    assert.ok(names.includes('其他'))
  })
})

describe('SHARE_TAGS seed 数据', () => {
  it('应有 10 个标签', () => {
    assert.equal(SHARE_TAGS.length, 10)
  })

  it('slug 应唯一', () => {
    const slugs = SHARE_TAGS.map(t => t.slug)
    assert.equal(new Set(slugs).size, slugs.length, 'slug 应唯一')
  })

  it('应包含 PRD §3.3.3 要求的标签', () => {
    const slugs = SHARE_TAGS.map(t => t.slug)
    assert.ok(slugs.includes('hd'))
    assert.ok(slugs.includes('bluray'))
    assert.ok(slugs.includes('4k'))
    assert.ok(slugs.includes('hdr'))
    assert.ok(slugs.includes('dolby-vision'))
    assert.ok(slugs.includes('chinese-sub'))
    assert.ok(slugs.includes('no-watermark'))
    assert.ok(slugs.includes('collection'))
    assert.ok(slugs.includes('direct-link'))
    assert.ok(slugs.includes('permanent'))
  })
})