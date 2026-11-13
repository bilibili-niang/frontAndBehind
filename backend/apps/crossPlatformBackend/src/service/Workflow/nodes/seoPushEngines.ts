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
    // 全引擎 0 成功 = 推送整体失败：抛错让 run 判 failed（RunEngine 失败自动投站内信），
    // 不再「成功地失败」（2026-11-13 修复——此前 google_sitemap 废弃端点每日 ok=0 仍判 success）
    const totalOk = summary.engines.reduce((sum, e) => sum + e.ok, 0)
    if (totalOk === 0) {
      const detail = summary.engines
        .map((e) => `${e.engine} ok=${e.ok}/fail=${e.fail}${e.error ? `（${e.error}）` : ''}`)
        .join('；')
      throw new NodeRunError(`全部引擎推送失败（共 ${urls.length} 条）：${detail}`)
    }
    return {
      totalUrls: summary.totalUrls,
      durationMs: summary.durationMs,
      engines: summary.engines.map(e => ({ engine: e.engine, ok: e.ok, fail: e.fail, durationMs: e.durationMs }))
    }
  }
}
