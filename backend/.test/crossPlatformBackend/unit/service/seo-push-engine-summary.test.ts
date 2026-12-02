/**
 * SEO 推送汇总回归测试：
 * pushSiteGroups 按「站点 × 引擎」执行，旧实现把每个站点的结果都塞进 engines[]，
 * 双站下 4 个引擎变成 8 条，seoPush.job 的成功率分母随之翻倍（显示 4/8）。
 * 现在对外按引擎合并，站点明细仍逐条落 seo_push_log。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/seo-push-engine-summary.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SeoCronService, type SeoEngine } from '@/service/SeoCronService'
import { SeoRepository } from '@/repository/SeoRepository'

describe('SeoCronService.pushSiteGroups 引擎汇总', () => {
  it('双站点下按引擎合并，engines 长度等于引擎数', async () => {
    const service = new SeoCronService()
    const pushes: string[] = []
    ;(service as any).pushToEngine = async (engine: SeoEngine, _urls: string[], siteBase: string) => {
      pushes.push(`${engine}@${siteBase}`)
      return {
        engine,
        ok: engine === 'bing' ? 10 : 0,
        fail: engine === 'bing' ? 0 : 10,
        durationMs: 100
      }
    }
    const original = SeoRepository.createPushLog
    ;(SeoRepository as any).createPushLog = async () => ({}) as any
    try {
      const summary = await service.pushSiteGroups('manual', ['bing', 'indexnow'], [
        { siteBase: 'https://www.fight4beauty.com', urls: ['u1'] },
        { siteBase: 'https://zandian.fight4beauty.com', urls: ['u2'] }
      ])
      assert.equal(pushes.length, 4, '站点 × 引擎仍要各推一次')
      assert.equal(summary.totalUrls, 2)
      assert.equal(summary.engines.length, 2, '对外汇总必须按引擎去重')
      const bing = summary.engines.find(e => e.engine === 'bing')!
      const indexnow = summary.engines.find(e => e.engine === 'indexnow')!
      assert.equal(bing.ok, 20)
      assert.equal(bing.fail, 0)
      assert.equal(bing.durationMs, 200)
      assert.equal(indexnow.fail, 20)
      // seoPush.job 用 engines.length 作为分母，修复后应为 1/2 而不是 1/4
      assert.equal(summary.engines.filter(e => e.fail === 0).length, 1)
    } finally {
      ;(SeoRepository as any).createPushLog = original
    }
  })
})
