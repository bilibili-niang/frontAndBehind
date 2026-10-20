/**
 * 触发数据清理节点（B 类整节点，2026-10-20 P3）：
 * 单块维护任务不拆细（需求 §1 分级），直接复用 DataCleanJob.execute——config 与定时任务页完全一致。
 */
import type { NodeExecutor } from '../types'
import { DataCleanJob } from '@/cron/jobs/dataClean.job'

export const dataCleanNode: NodeExecutor = {
  type: 'dataClean',
  name: '数据清理',
  icon: 'ClearOutlined',
  group: 'business',
  outputHint: '清理报告（cron/消息/过期日志删除量）',
  configSchema: [
    { key: 'logRetentionDays', label: '任务日志保留天数', type: 'number', defaultValue: 30 },
    { key: 'appLogMaxSizeMB', label: 'app_log 大小上限（MB）', type: 'number', defaultValue: 500 },
    { key: 'appLogTargetSizeMB', label: 'app_log 清理目标（MB）', type: 'number', defaultValue: 300 },
    { key: 'messageReadRetentionDays', label: '已读消息保留天数', type: 'number', defaultValue: 30 },
    { key: 'hardDeleteDeadNoTree', label: '硬删「失效且无树」资源', type: 'boolean', defaultValue: false, help: '只删 linkStatus=2 失效（确定性判死），不动 3=ERROR' }
  ],
  async run(ctx) {
    const job = new DataCleanJob()
    const result = await job.execute(
      {
        logRetentionDays: Number(ctx.config.logRetentionDays || 30),
        appLogMaxSizeMB: Number(ctx.config.appLogMaxSizeMB || 500),
        appLogTargetSizeMB: Number(ctx.config.appLogTargetSizeMB || 300),
        messageReadRetentionDays: Number(ctx.config.messageReadRetentionDays || 30),
        hardDeleteDeadNoTree: !!ctx.config.hardDeleteDeadNoTree
      },
      { logId: 'workflow-node', jobId: `workflow:${ctx.runId ?? 0}`, triggerType: 'manual' }
    )
    return { success: result.success, message: result.message, data: (result.data as Record<string, any>) ?? null }
  }
}
