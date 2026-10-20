/**
 * 触发 AI 审查节点（业务）：整体复用 AiReviewService.startForIds——
 * 成熟复杂逻辑（并发池/熔断/敏感词分类）封装为业务节点而非通用节点重搭（需求 §11 S2 决策）。
 * 语义：异步任务句柄——节点立即返回 reviewRunId，进度走消息盒子/WS，不阻塞工作流。
 */
import type { NodeExecutor } from '../types'
import { NodeRunError, requireConfig } from '../types'
import { aiReviewService } from '@/service/Share/AiReviewService'
import { interpolateValue } from '../utils/template'

export const aiReviewNode: NodeExecutor = {
  type: 'aiReview',
  name: '触发AI审查',
  icon: 'SafetyCertificate',
  group: 'business',
  outputHint: '{ reviewRunId, total }（异步任务句柄，进度走消息盒子）',
  configSchema: [
    { key: 'ids', label: '资源 id 列表', type: 'textarea', required: true, placeholder: '逗号分隔，支持 {{引用}}（如 {{shareQuery.items}} 需先经数组处理 pluck）' },
    {
      key: 'engine',
      label: '审查引擎',
      type: 'select',
      defaultValue: 'llm',
      options: [
        { label: 'LLM 审查', value: 'llm' },
        { label: '规则审查', value: 'code' }
      ]
    }
  ],
  async run(ctx) {
    requireConfig(ctx, ['ids'])
    const raw = typeof ctx.config.ids === 'string' ? interpolateValue(ctx.config.ids, { scope: ctx.vars }) : ctx.config.ids
    const ids = String(Array.isArray(raw) ? raw.join(',') : raw)
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    if (!ids.length) throw new NodeRunError('资源 id 列表为空')
    const result = await aiReviewService.startForIds(ids, { engine: ctx.config.engine === 'code' ? 'code' : 'llm' })
    return { reviewRunId: result.runId, total: result.total }
  }
}
