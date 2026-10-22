/**
 * 爬取僵尸守卫节点（业务方法节点，2026-10-22 拆分自 panCrawl 整节点）：
 * 单一逻辑 = 检查运行中爬取任务——超时僵尸标失败放行（canRun=true），
 * 活任务在跑则拦截（canRun=false，对齐 job「跳过本次」语义）。输出 { canRun, runningId? }。
 */
import type { NodeExecutor } from '../types'
import { panCrawlService } from '@/service/PanCrawl/PanCrawlService'

const ZOMBIE_STALE_MS = 10 * 60 * 1000

export const panCrawlZombieGuardNode: NodeExecutor = {
  type: 'panCrawlZombieGuard',
  name: '爬取僵尸守卫',
  icon: 'ScanOutlined',
  group: 'business',
  outputHint: '{ canRun, runningId? }（canRun=false = 有活任务在跑，跳过本次）',
  configSchema: [],
  async run(ctx) {
    void ctx
    const runningTasks = await panCrawlService.listTasks({ status: 'running', current: 1, size: 1 })
    if (runningTasks.records.length === 0) return { canRun: true }
    const running = runningTasks.records[0] as any
    const staleMs = Date.now() - new Date(running.updatedAt).getTime()
    if (staleMs > ZOMBIE_STALE_MS) {
      await panCrawlService.failZombieTask(
        running.id,
        `僵尸任务兜底：超过 ${ZOMBIE_STALE_MS / 60000} 分钟无进度更新（最后更新 ${new Date(running.updatedAt).toISOString()}）`
      )
      return { canRun: true, runningId: running.id }
    }
    return { canRun: false, runningId: running.id }
  }
}
