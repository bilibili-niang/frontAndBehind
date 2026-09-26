/**
 * 文件树补全定时任务（treeRefresh）
 *
 * 0925 运营债闭环：2.5 万导入资源（excel 收录/磁力）无建树自动推进——
 * file-tree/refresh 仅管理端手动触发（全局单任务锁），无树资源的详情卡片
 * 被 D3「有树门槛」锁在首页外。本任务按 scope=noTree 分批推进建树：
 * 每次执行触发一个批次（batchSize 条，默认 100），批内逐条探测由
 * ShareFileTreeService 的 SequentialItemJob 承担（全局锁防并发，跑不完
 * 剩余量下次继续），直到全量有树为止（此时 startJob 返回 total=0，任务空转）。
 *
 * 注意：与手动触发的 file-tree/refresh 共用全局单任务锁——管理页手动刷新
 * 期间本任务触发会拿到 reused jobId 且不新增批次（幂等无害）。
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import { shareFileTreeService } from '@/service/Share/ShareFileTreeService'
import { info as logInfo } from '@/config/log4j'

export interface TreeRefreshConfig {
  /** 每次执行触发批数（noTree 模式单批硬上限 500 条，由 ShareFileTreeService 约束） */
  batchCount: number
  /** 0925 新增：启用旧树重探（stale 模式），重探 probedAt 早于 staleDays 天前的树 */
  enableStaleRefresh: boolean
  /** stale 模式：重探多少天以上的旧树 */
  staleDays: number
}

export class TreeRefreshJob extends BaseJob {
  name = '文件树补全'
  type = 'treeRefresh'
  description = '为从未建树的活链分批建树（noTree 分批推进，解锁 C 端首页卡片展示）'

  private treeService = shareFileTreeService

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'batchCount', label: '每轮触发批数', type: 'number', default: 1, min: 1, max: 10, required: true },
        { key: 'enableStaleRefresh', label: '同时重探旧树', type: 'boolean', default: false },
        { key: 'staleDays', label: '旧树判定天数（probedAt 早于 N 天）', type: 'number', default: 7, min: 1, max: 90, required: false }
      ]
    }
  }

  async execute(config: TreeRefreshConfig, context: JobContext): Promise<JobResult> {
    void context
    const batchCount = Math.min(10, Math.max(1, Number(config?.batchCount) || 1))
    const enableStale = config?.enableStaleRefresh === true
    const staleDays = Math.min(90, Math.max(1, Number(config?.staleDays) || 7))
    let triggered = 0
    let total = 0
    // noTree 单批硬上限 500（服务端 STALE_HARD_LIMIT），batchCount 控制串行触发几批；
    // 全局单任务锁下第二批会复用进行中的 jobId（幂等无害）
    for (let i = 0; i < batchCount; i++) {
      const start = await this.treeService.startJob({ scope: 'noTree' })
      if (!start.jobId) break
      triggered++
      total = start.total
      logInfo(`[TreeRefreshJob] 批 ${i + 1}/${batchCount} 触发 jobId=${start.jobId} 共 ${start.total} 条${start.reused ? '（复用进行中）' : ''}`)
    }
    // stale 模式（0925）：触发旧树重探，走 file-tree/refresh 的 stale scope（全局锁复用进行中任务）
    if (enableStale) {
      const before = new Date(Date.now() - staleDays * 24 * 3600 * 1000).toISOString().slice(0, 10)
      const start = await this.treeService.startJob({ scope: 'stale', before })
      if (start.jobId) {
        triggered++
        total += start.total
        logInfo(`[TreeRefreshJob] stale 重探 jobId=${start.jobId} 共 ${start.total} 条`)
      }
    }
    if (!triggered) {
      return { success: true, message: '没有待建树的活链（全量有树）', data: { total: 0 } }
    }
    return {
      success: true,
      message: `已触发建树批次 ${triggered}/${batchCount}（每批 ≤500 条）`,
      data: { triggered, total, batchCount }
    }
  }
}
