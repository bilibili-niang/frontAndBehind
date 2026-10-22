/**
 * 清理应用日志节点（业务方法节点，2026-10-22 拆分自 dataClean 整节点）：
 * 单一逻辑 = app_log 超上限分批删最旧至目标大小 + OPTIMIZE 物理压缩。
 * 未超上限时不动作（deleted=0）。输出 { deleted, beforeMB, afterMB }。
 */
import type { NodeExecutor } from '../types'
import { cleanAppLog } from '@/service/DataCleanService'

export const dataCleanAppLogNode: NodeExecutor = {
  type: 'dataCleanAppLog',
  name: '清理应用日志',
  icon: 'ClearOutlined',
  group: 'business',
  outputHint: '{ deleted, beforeMB, afterMB }',
  configSchema: [
    { key: 'maxSizeMB', label: '触发清理的表大小上限（MB）', type: 'number', defaultValue: 100 },
    { key: 'targetSizeMB', label: '清理目标大小（MB）', type: 'number', defaultValue: 50 }
  ],
  async run(ctx) {
    const maxSizeMB = Math.max(10, Number(ctx.config.maxSizeMB) || 100)
    const targetSizeMB = Math.max(1, Number(ctx.config.targetSizeMB) || 50)
    return cleanAppLog(maxSizeMB, targetSizeMB)
  }
}
