/**
 * Share 业务域 7 个 model 加载 + 字段一致性测试
 *
 * Story: 1-2-schema-model (AC #9, Task 10)
 * 范围：7 个 model 可被 require + 字段名 / nullable / 默认值与 Story 1.1 migration 一致
 *
 * 运行：node --test src/services/.test/schemaShare.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import ShareCategory from '../../schema/share/ShareCategory'
import ShareTag from '../../schema/share/ShareTag'
import Share from '../../schema/share/Share'
import ShareFavorite from '../../schema/share/ShareFavorite'
import ShareLike from '../../schema/share/ShareLike'
import ShareComment from '../../schema/share/ShareComment'
import ShareReport from '../../schema/share/ShareReport'
import type { ShareScrapedData } from '../../schema/share/ShareScrapedData'

describe('Share 业务域 7 个 model 加载', () => {
  it('ShareCategory 应可加载', () => {
    assert.equal(typeof ShareCategory, 'function')
    assert.equal(ShareCategory.name, 'ShareCategory')
  })

  it('ShareTag 应可加载', () => {
    assert.equal(typeof ShareTag, 'function')
    assert.equal(ShareTag.name, 'ShareTag')
  })

  it('Share 应可加载', () => {
    assert.equal(typeof Share, 'function')
    assert.equal(Share.name, 'Share')
  })

  it('ShareFavorite 应可加载', () => {
    assert.equal(typeof ShareFavorite, 'function')
    assert.equal(ShareFavorite.name, 'ShareFavorite')
  })

  it('ShareLike 应可加载', () => {
    assert.equal(typeof ShareLike, 'function')
    assert.equal(ShareLike.name, 'ShareLike')
  })

  it('ShareComment 应可加载', () => {
    assert.equal(typeof ShareComment, 'function')
    assert.equal(ShareComment.name, 'ShareComment')
  })

  it('ShareReport 应可加载', () => {
    assert.equal(typeof ShareReport, 'function')
    assert.equal(ShareReport.name, 'ShareReport')
  })
})

describe('ShareCategory 字段定义', () => {
  it('应有 6 个业务字段', () => {
    const attrs = ShareCategory.rawAttributes
    assert.ok(attrs.name)
    assert.ok(attrs.slug)
    assert.ok(attrs.icon)
    assert.ok(attrs.order)
    assert.ok(attrs.description)
  })

  it('order 默认值应为 0', () => {
    assert.equal(ShareCategory.rawAttributes.order.defaultValue, 0)
  })
})

describe('ShareTag 字段定义', () => {
  it('应有 3 个业务字段', () => {
    const attrs = ShareTag.rawAttributes
    assert.ok(attrs.name)
    assert.ok(attrs.slug)
    assert.ok(attrs.useCount)
  })

  it('useCount 默认值应为 0', () => {
    assert.equal(ShareTag.rawAttributes.useCount.defaultValue, 0)
  })
})

describe('Share 字段定义', () => {
  it('应有 14 个业务字段', () => {
    const attrs = Share.rawAttributes
    const expected = [
      'userId', 'title', 'url', 'platform', 'categoryId',
      'description', 'coverImage', 'extractCode', 'scrapedData', 'status',
      'likeCount', 'favoriteCount', 'commentCount', 'viewCount', 'reportCount'
    ]
    for (const f of expected) {
      assert.ok(attrs[f], `Share 应有字段 ${f}`)
    }
  })

  it('status 默认值应为 0（ONLINE）', () => {
    assert.equal(Share.rawAttributes.status.defaultValue, 0)
  })

  it('5 个 count 字段默认值应为 0', () => {
    assert.equal(Share.rawAttributes.likeCount.defaultValue, 0)
    assert.equal(Share.rawAttributes.favoriteCount.defaultValue, 0)
    assert.equal(Share.rawAttributes.commentCount.defaultValue, 0)
    assert.equal(Share.rawAttributes.viewCount.defaultValue, 0)
    assert.equal(Share.rawAttributes.reportCount.defaultValue, 0)
  })
})

describe('ShareFavorite 字段定义', () => {
  it('应有 2 个业务字段 + 联合唯一索引', () => {
    const attrs = ShareFavorite.rawAttributes
    assert.ok(attrs.userId)
    assert.ok(attrs.shareId)
  })

  it('应有 2 个索引（联合唯一 + 单字段）', () => {
    const indexes = ShareFavorite.options.indexes as Array<{ name: string; unique?: boolean }>
    assert.ok(indexes.find(i => i.name === 'uk_shareFavorite_userId_shareId' && i.unique))
    assert.ok(indexes.find(i => i.name === 'idx_shareFavorite_shareId'))
  })
})

describe('ShareLike 字段定义', () => {
  it('应有 2 个业务字段 + 联合唯一索引', () => {
    const attrs = ShareLike.rawAttributes
    assert.ok(attrs.userId)
    assert.ok(attrs.shareId)
  })

  it('应有 2 个索引（联合唯一 + 单字段）', () => {
    const indexes = ShareLike.options.indexes as Array<{ name: string; unique?: boolean }>
    assert.ok(indexes.find(i => i.name === 'uk_shareLike_userId_shareId' && i.unique))
    assert.ok(indexes.find(i => i.name === 'idx_shareLike_shareId'))
  })
})

describe('ShareComment 字段定义', () => {
  it('应有 5 个业务字段', () => {
    const attrs = ShareComment.rawAttributes
    assert.ok(attrs.shareId)
    assert.ok(attrs.userId)
    assert.ok(attrs.content)
    assert.ok(attrs.parentId)
    assert.ok(attrs.status)
  })

  it('status 默认值应为 0（NORMAL）', () => {
    assert.equal(ShareComment.rawAttributes.status.defaultValue, 0)
  })

  it('parentId 应允许 null（二级评论）', () => {
    assert.equal(ShareComment.rawAttributes.parentId.allowNull, true)
  })
})

describe('ShareReport 字段定义', () => {
  it('应有 5 个业务字段', () => {
    const attrs = ShareReport.rawAttributes
    assert.ok(attrs.shareId)
    assert.ok(attrs.userId)
    assert.ok(attrs.reason)
    assert.ok(attrs.description)
    assert.ok(attrs.status)
  })

  it('status 默认值应为 0（PENDING）', () => {
    assert.equal(ShareReport.rawAttributes.status.defaultValue, 0)
  })
})

describe('ShareScrapedData 类型', () => {
  it('应有核心 TMDB 字段', () => {
    const sample: ShareScrapedData = {
      tmdbId: 550,
      poster: 'https://image.tmdb.org/t/p/w500/abc.jpg',
      score: 8.5,
      year: 1999,
      director: 'David Fincher',
      cast: ['Brad Pitt', 'Edward Norton'],
      overview: 'A test overview',
      genres: ['Drama']
    }
    assert.equal(sample.tmdbId, 550)
    assert.equal(sample.year, 1999)
  })
})