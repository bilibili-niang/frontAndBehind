/**
 * 爬取僵尸守卫回归测试：
 * 旧实现只取 status=running 的第一条，首条活任务 + 第二条僵尸时会永久阻塞自动爬取。
 * 现在服务层跨页遍历全部 running 任务，工作流节点复用同一实现。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/pan-crawl-zombie-guard.test.ts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import PanCrawlService, { panCrawlService } from '@/service/PanCrawl/PanCrawlService'
import { panCrawlZombieGuardNode } from '@/service/Workflow/nodes/panCrawlZombieGuard'

describe('PanCrawlService.guardZombie 全量遍历', () => {
  it('跨页回收所有僵尸，活任务存在时拦截', async () => {
    const service = new PanCrawlService()
    const now = Date.now()
    const filler = Array.from({ length: 198 }, (_, i) => ({
      id: `idle-${i}`,
      updatedAt: new Date(now - 1000).toISOString()
    }))
    const pages: Record<number, any> = {
      1: {
        total: 201,
        records: [
          { id: 'stale-1', updatedAt: new Date(now - 60 * 60 * 1000).toISOString() },
          { id: 'live', updatedAt: new Date(now - 1000).toISOString() },
          ...filler
        ]
      },
      2: {
        total: 201,
        records: [{ id: 'stale-2', updatedAt: new Date(now - 90 * 60 * 1000).toISOString() }]
      }
    }
    ;(service as any).listTasks = async (q: any) => pages[q.current]
    const failed: string[] = []
    ;(service as any).failZombieTask = async (id: string) => { failed.push(id) }
    const result = await service.guardZombie(10 * 60 * 1000)
    assert.deepEqual(failed, ['stale-1', 'stale-2'])
    assert.equal(result.canRun, false)
    assert.equal(result.runningId, 'live')
  })

  it('全部为僵尸时放行', async () => {
    const service = new PanCrawlService()
    const stale = { id: 'stale', updatedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString() }
    ;(service as any).listTasks = async () => ({ total: 1, records: [stale] })
    const failed: string[] = []
    ;(service as any).failZombieTask = async (id: string) => { failed.push(id) }
    const result = await service.guardZombie(10 * 60 * 1000)
    assert.deepEqual(failed, ['stale'])
    assert.deepEqual(result, { canRun: true })
  })

  it('工作流节点复用服务层守卫，不再自行只取第一条', async () => {
    const original = (panCrawlService as any).guardZombie
    ;(panCrawlService as any).guardZombie = async (threshold: number) => ({ canRun: true, threshold })
    try {
      const out = await panCrawlZombieGuardNode.run({} as any)
      assert.deepEqual(out, { canRun: true, threshold: 10 * 60 * 1000 })
    } finally {
      ;(panCrawlService as any).guardZombie = original
    }
  })
})
