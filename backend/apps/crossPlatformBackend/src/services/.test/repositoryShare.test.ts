/**
 * Share 业务域 7 个 Repository 加载 + 继承 + model 关联测试
 *
 * Story: 1-3-repository-layer (Task 8)
 *
 * 运行：node --test src/services/.test/repositoryShare.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import BaseRepository from '../../repository/BaseRepository'
import ShareCategoryRepository from '../../repository/ShareCategoryRepository'
import ShareTagRepository from '../../repository/ShareTagRepository'
import ShareRepository from '../../repository/ShareRepository'
import ShareFavoriteRepository from '../../repository/ShareFavoriteRepository'
import ShareLikeRepository from '../../repository/ShareLikeRepository'
import ShareCommentRepository from '../../repository/ShareCommentRepository'
import ShareReportRepository from '../../repository/ShareReportRepository'

describe('Share 7 个 Repository 加载', () => {
  const cases: Array<{ name: string; repo: any; expectedModel: string }> = [
    { name: 'ShareCategoryRepository', repo: new ShareCategoryRepository(), expectedModel: 'ShareCategory' },
    { name: 'ShareTagRepository', repo: new ShareTagRepository(), expectedModel: 'ShareTag' },
    { name: 'ShareRepository', repo: new ShareRepository(), expectedModel: 'Share' },
    { name: 'ShareFavoriteRepository', repo: new ShareFavoriteRepository(), expectedModel: 'ShareFavorite' },
    { name: 'ShareLikeRepository', repo: new ShareLikeRepository(), expectedModel: 'ShareLike' },
    { name: 'ShareCommentRepository', repo: new ShareCommentRepository(), expectedModel: 'ShareComment' },
    { name: 'ShareReportRepository', repo: new ShareReportRepository(), expectedModel: 'ShareReport' }
  ]

  for (const { name, repo, expectedModel } of cases) {
    it(`${name} 应可实例化`, () => {
      assert.ok(repo, `${name} 应存在`)
    })

    it(`${name} 应继承 BaseRepository`, () => {
      assert.ok(repo instanceof BaseRepository, `${name} 应继承 BaseRepository`)
    })

    it(`${name} 应绑定 model ${expectedModel}`, () => {
      const model = (repo as any).model
      assert.ok(model, 'model 应存在')
      assert.equal(model.name, expectedModel, `model.name 应为 ${expectedModel}`)
    })
  }
})