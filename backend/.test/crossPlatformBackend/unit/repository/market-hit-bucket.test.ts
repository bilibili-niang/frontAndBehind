/**
 * MarketRepository.hitStatsByBucket 回归测试：
 * Sequelize raw:true 下 hit 为 TINYINT(1) 数字 1/0，旧实现用 `r.hit === true/false`
 * 严格比较导致命中/未命中恒为 0，且把未回填行（null）计入 total。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/repository/market-hit-bucket.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import MarketOutlook from '@/schema/market/MarketOutlook'
import MarketRepository from '@/repository/MarketRepository'

describe('MarketRepository.hitStatsByBucket 命中归一', () => {
  it('数字 1/0 被识别为命中/未命中，null 不计入 total', async () => {
    const repo = new MarketRepository()
    const original = (MarketOutlook as any).findAll
    ;(MarketOutlook as any).findAll = async () => [
      { direction: 'tech', action: 'buy', conviction: 'high', hit: 1 },
      { direction: 'tech', action: 'buy', conviction: 'high', hit: 0 },
      { direction: 'tech', action: 'buy', conviction: 'high', hit: null },
      { direction: 'tech', action: 'hold', conviction: 'low', hit: '1' },
      { direction: 'tech', action: 'hold', conviction: 'low', hit: null }
    ]
    try {
      const stats = await repo.hitStatsByBucket('tech')
      assert.deepEqual(stats.byAction.buy, { total: 2, hitCount: 1, missCount: 1, hitRate: 50 })
      assert.deepEqual(stats.byAction.hold, { total: 1, hitCount: 1, missCount: 0, hitRate: 100 })
      assert.equal(stats.byConviction.high.total, 2)
      assert.equal(stats.byDirection.tech.total, 3)
      assert.equal(stats.byDirection.tech.hitCount, 2)
      assert.equal(stats.byDirection.tech.missCount, 1)
    } finally {
      ;(MarketOutlook as any).findAll = original
    }
  })
})
