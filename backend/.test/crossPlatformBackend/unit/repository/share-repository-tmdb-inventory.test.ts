/**
 * ShareRepository.findTmdbInventoryRows 回归测试：
 * sequelize.query(type: QueryTypes.SELECT) 直接返回行数组，不能像默认模式那样 [rows] 解构。
 * 2026-11-19 下沉时误用解构 → 生产 TMDB 片单收录连续失败「rows is not iterable」。
 *
 * 用 mock sequelize.query 走真实 repository 方法，确保解构形态错误会被测试拦截。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/repository/share-repository-tmdb-inventory.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import ShareRepository from '@/repository/ShareRepository'

describe('findTmdbInventoryRows 行数组处理', () => {
  it('QueryTypes.SELECT 返回行数组时返回全部行', async () => {
    const repo = new ShareRepository()
    const fakeModel: any = {
      sequelize: {
        query: async (_sql: string, _opts: any) => [
          { title: '复仇', metaId: '1355228' },
          { title: '追逐珊瑚', metaId: '432615' }
        ]
      }
    }
    ;(repo as any).model = fakeModel
    const rows = await repo.findTmdbInventoryRows(['复仇', '追逐珊瑚'], ['1355228', '432615'], 'movie')
    assert.ok(Array.isArray(rows), '必须返回数组——生产报错根因就是返回了首行对象')
    assert.equal(rows.length, 2)
    assert.deepEqual(rows.map((r) => r.title), ['复仇', '追逐珊瑚'])
  })

  it('query 返回空数组时返回空数组', async () => {
    const repo = new ShareRepository()
    ;(repo as any).model = { sequelize: { query: async () => [] } }
    const rows = await repo.findTmdbInventoryRows([], [], 'tv')
    assert.deepEqual(rows, [])
  })

  it('query 返回 undefined 时兜底空数组', async () => {
    const repo = new ShareRepository()
    ;(repo as any).model = { sequelize: { query: async () => undefined } }
    const rows = await repo.findTmdbInventoryRows(['x'], ['1'], 'tv')
    assert.deepEqual(rows, [])
  })
})
