/**
 * SEO 引擎推送节点（业务方法节点，2026-10-22 拆分自 seoPush 整节点）：
 * 单一逻辑 = 对上游 urls 列表逐引擎串行推送（限流/重试/落库 seo_push_log 内聚在 service）。
 * 参数：engines（逗号分隔，空=全量五通道）、triggerType；urls 支持 {{引用}} 动态传入。
 */
import type { NodeExecutor } from '../types'
import { NodeRunError, requireConfig } from '../types'
import { seoCronService } from '@/service/SeoCronService'
import { interpolateValue } from '../utils/template'

const ENGINES = ['bing', 'indexnow', 'yandex', 'google_sitemap', 'baidu'] as const

export const seoPushEnginesNode: NodeExecutor = {
  type: 'seoPushEngines',
  name: 'SEO 引擎推送',
  icon: 'SendOutlined',
  group: 'business',
  outputHint: '{ totalUrls, engines: [{ engine, ok, fail, durationMs }] }',
  configSchema: [
    { key: 'urls', label: 'URL 列表', type: 'textarea', required: true, placeholder: '{{seoCollectUrls.urls}}（数组引用）或逗号分隔字面量' },
    { key: 'engines', label: '推送引擎（逗号分隔；空=全量）', type: 'text', placeholder: 'bing,indexnow,yandex,google_sitemap,baidu' },
    {
      key: 'triggerType',
      label: '触发来源（推送日志落库口径）',
      type: 'select',
      defaultValue: 'cron',
      options: [
        { label: 'cron', value: 'cron' },
        { label: 'manual', value: 'manual' },
        { label: 'content_change', value: 'content_change' }
      ]
    }
  ],
  async run(ctx) {
    requireConfig(ctx, ['urls'])
    const parsed = interpolateValue(String(ctx.config.urls), { scope: ctx.vars })
    const urls = Array.isArray(parsed)
      ? parsed.map(String)
      : String(parsed ?? '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
    if (!urls.length) throw new NodeRunError('URL 列表为空（检查上游 seoCollectUrls 输出或字面量）')
    const engines = String(ctx.config.engines || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .filter(e => (ENGINES as readonly string[]).includes(e))
    const engineList = (engines.length ? engines : [...ENGINES]) as typeof ENGINES[number][]
    const triggerType = (['cron', 'manual', 'content_change'] as const).includes(ctx.config.triggerType)
      ? ctx.config.triggerType
      : 'cron'
    const summary = await seoCronService.pushUrls(triggerType, engineList, urls)
    return {
      totalUrls: summary.totalUrls,
      durationMs: summary.durationMs,
      engines: summary.engines.map(e => ({ engine: e.engine, ok: e.ok, fail: e.fail, durationMs: e.durationMs }))
    }
  }
}
