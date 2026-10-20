/**
 * SEO 推送节点（B 类整节点，2026-10-20 P3）：复用 SeoPushJob.execute。
 */
import type { NodeExecutor } from '../types'
import { SeoPushJob } from '@/cron/jobs/seoPush.job'

export const seoPushNode: NodeExecutor = {
  type: 'seoPush',
  name: 'SEO 推送',
  icon: 'SendOutlined',
  group: 'business',
  outputHint: '推送摘要（各引擎成功/失败计数）',
  configSchema: [
    {
      key: 'engines',
      label: '推送引擎（多选，逗号分隔；空=全量）',
      type: 'text',
      placeholder: 'bing,bingbot,baidu,google,indexnow'
    }
  ],
  async run(ctx) {
    const engines = String(ctx.config.engines || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    const job = new SeoPushJob()
    const result = await job.execute(
      engines.length ? { engines: engines as never } : {},
      { logId: 'workflow-node', jobId: `workflow:${ctx.runId ?? 0}`, triggerType: 'manual' }
    )
    return { success: result.success, message: result.message, data: (result.data as Record<string, any>) ?? null }
  }
}
