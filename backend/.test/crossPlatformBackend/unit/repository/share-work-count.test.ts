/**
 * ShareRepository 作品列表性能回归：
 * 1) countWorkGroups 旧实现把 4.2 万 share.id 拉进 Node 再 JS 去重；改为两条 SQL 聚合
 * 2) findWorkShareRows 旧 attributes.include 等价 SELECT *，4.2 万行按 viewCount 排序
 *    触发 MySQL「Out of sort memory」使 /api/share/works 500；改为显式瘦列
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/repository/share-work-count.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import ShareRepository from '@/repository/ShareRepository'

describe('ShareRepository 作品计数与瘦列投影', () => {
  it('countWorkGroups 用两条 SQL 聚合，不再全量拉主键', async () => {
    const repo = new ShareRepository()
    const calls: string[] = []
    ;(repo as any).buildPublicScopeWhere = async () => ({ sourceType: 'crawl' })
    ;(repo as any).model = {
      sequelize: {
        query: async (sql: string) => {
          calls.push(sql)
          return [{ c: calls.length === 1 ? 10 : 5 }]
        },
        getQueryInterface: () => ({
          queryGenerator: { getWhereConditions: () => '`share`.`sourceType` = \'crawl\'' }
        })
      }
    }
    const total = await repo.countWorkGroups({})
    assert.equal(total, 15)
    assert.equal(calls.length, 2)
    assert.ok(calls[0].includes('COUNT(DISTINCT'))
    assert.ok(calls[1].includes('NOT EXISTS'))
    assert.ok(calls.every(sql => sql.includes('`share`.`deletedAt` IS NULL')))
  })

  it('findWorkShareRows 只投影卡片所需瘦列', async () => {
    const repo = new ShareRepository()
    let options: any = null
    ;(repo as any).buildPublicScopeWhere = async () => ({})
    ;(repo as any).model = {
      findAll: async (opts: any) => {
        options = opts
        return []
      }
    }
    await repo.findWorkShareRows({}, 'hot', 24, 0)
    assert.ok(Array.isArray(options.attributes), '必须使用显式瘦列数组')
    for (const heavy of ['fileTree', 'tmdbMeta', 'aiReviewResult']) {
      assert.ok(!options.attributes.includes(heavy), `不应投影大列 ${heavy}`)
    }
    assert.ok(options.attributes.includes('viewCount'))
    assert.deepEqual(options.order, [['viewCount', 'DESC'], ['id', 'ASC']])
  })
})
