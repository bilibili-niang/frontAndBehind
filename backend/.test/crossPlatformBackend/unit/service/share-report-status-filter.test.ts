/**
 * ShareReportService.list 状态筛选回归测试：
 * controller 的 ctx.query.status 恒为字符串，旧实现用 `typeof === 'number'` 判断，
 * 导致管理端按状态筛选静默失效（status=0/1 都返回全量）。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/share-report-status-filter.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ShareReportService } from '@/service/Share/ShareReportService'

describe('ShareReportService.list 状态筛选', () => {
  function makeService() {
    const service = new ShareReportService()
    let capturedWhere: Record<string | symbol, unknown> | null = null
    ;(service as any).shareReportRepository = {
      paginate: async (_pagination: any, options: any) => {
        capturedWhere = options.where
        return { records: [], total: 0, current: 1, size: 20 }
      }
    }
    return { service, getWhere: () => capturedWhere }
  }

  it('字符串状态被转换为数字并下推到 where', async () => {
    for (const raw of ['0', '1', '2', 0, 1, 2]) {
      const { service, getWhere } = makeService()
      await service.list({ current: 1, size: 20, status: raw as any })
      assert.deepEqual(getWhere(), { status: Number(raw) })
    }
  })

  it('不传状态时不下推 status 条件', async () => {
    for (const raw of [undefined, null, '']) {
      const { service, getWhere } = makeService()
      await service.list({ current: 1, size: 20, status: raw as any })
      assert.deepEqual(getWhere(), {})
    }
  })

  it('非法状态抛出业务错误', async () => {
    for (const raw of ['abc', '9', '-1', '1.5']) {
      const { service } = makeService()
      await assert.rejects(
        () => service.list({ current: 1, size: 20, status: raw as any }),
        /投诉状态非法/
      )
    }
  })
})
