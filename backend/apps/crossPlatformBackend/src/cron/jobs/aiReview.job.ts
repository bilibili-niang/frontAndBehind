/**
 * AI 资源审查定时任务
 *
 * 来源：.temp/share-ai-review/ 服务端化（2026-09-14，需求「逻辑耦合进项目 + 定时任务启动」）
 * 需求：.docs/09-14/AI资源审查需求.md
 *
 * 流程：LLM 探活预检 → 批量审查上架中未审资源（分类/匹配/违法 + 作品清单识别 + TMDB 富化）
 *       → 写回 share 表 aiReview* 三列；apply 时高置信违法下架 + 分类修正
 * 进度：WS 实时推送 share:ai-review:<runId>:progress / :finished；结果汇总进 cron_log
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import { aiReviewService } from '@/service/Share/AiReviewService'

export interface AiReviewConfig {
  /** 单次审查条数上限；0 = 不限（整轮跑完所有待审） */
  limit: number
  /** 自动处置：高置信违法下架 + 分类修正（关闭则只标记） */
  apply: boolean
  /** 条间隔毫秒（对 LLM 网关限速） */
  intervalMs: number
  /** 指定 share id 定向重审（逗号/换行分隔；优先于 limit 候选集） */
  ids?: string
  /** 并发路数（默认 1 串行；m3 内网免费网关建议 ≤4，过高怕网关堆积 5xx） */
  concurrency?: number
}

export class AiReviewJob extends BaseJob {
  name = 'AI 资源审查'
  type = 'aiReview'
  description =
    '批量审查上架资源（分类识别/匹配校验/违法审查/作品清单识别），结果写回 share 表 aiReview* 三列；自动处置含高置信违法下架与分类修正，tmdbMeta 永不改'

  async execute(config: AiReviewConfig, context: JobContext): Promise<JobResult> {
    void context
    const { limit = 50, apply = true, intervalMs = 300, ids, concurrency } = config || {}
    const idList = (ids || '')
      .split(/[\s,，]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    if (aiReviewService.isRunning()) {
      return { success: true, message: '已有 AI 审查任务在运行，跳过本次' }
    }

    const summary = await aiReviewService.runBatch({ limit, apply, intervalMs, concurrency, ids: idList.length > 0 ? idList : undefined })

    if (summary.aborted) {
      throw new Error(`AI 审查熔断中止（LLM 额度/权限类错误）：已审 ${Object.values(summary.stats).reduce((a, b) => a + b, 0)}/${summary.total}`)
    }
    if (summary.total === 0) {
      return { success: true, message: '无待审条目', data: summary }
    }

    const statText = Object.entries(summary.stats)
      .map(([k, v]) => `${k}=${v}`)
      .join(' ')
    const applyText = Object.entries(summary.applied)
      .map(([k, v]) => `${k}=${v}`)
      .join(' ')
    return {
      success: true,
      message: `审查完成 ${summary.total} 条：${statText}${applyText ? `；处置 ${applyText}` : ''}`,
      data: summary
    }
  }

  /** LLM 全链路不可达（如内网环境无 StepFun 通道）时跳过本次执行 */
  async preCheck(): Promise<boolean> {
    const { ok } = await aiReviewService.preCheck()
    return ok
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'limit', label: '单次审查条数上限（0=不限）', type: 'number', default: 50, min: 0, max: 10000 },
        { key: 'apply', label: '自动处置（下架/分类修正）', type: 'boolean', default: true },
        { key: 'intervalMs', label: '条间隔毫秒', type: 'number', default: 1000, min: 0, max: 60000 },
        { key: 'ids', label: '指定资源 ID 重审（可选，逗号分隔，优先于条数上限）', type: 'textarea', placeholder: '如：85394d6b554b4bcfb2664b7a122d0ae9, 5f1cfd16f7944243bcee2413351ebef6' }
      ]
    }
  }
}
