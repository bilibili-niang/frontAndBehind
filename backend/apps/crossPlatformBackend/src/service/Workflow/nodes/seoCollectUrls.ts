/**
 * SEO 收集 URL 节点（业务方法节点，2026-10-22 拆分自 seoPush 整节点）：
 * 单一逻辑 = SeoCronService.collectUrls()（静态页 + 活跃页 + 资源详情全量，去重）。
 * 输出 { urls, count } 给下游 seoPushEngines 推送（{{引用}} 动态传参）。
 */
import type { NodeExecutor } from '../types'
import { seoCronService } from '@/service/SeoCronService'

export const seoCollectUrlsNode: NodeExecutor = {
  type: 'seoCollectUrls',
  name: 'SEO 收集 URL',
  icon: 'LinkOutlined',
  group: 'business',
  outputHint: '{ urls: string[], count }（待推送 URL 列表）',
  configSchema: [],
  async run(ctx) {
    void ctx
    const urls = await seoCronService.collectUrls()
    return { urls, count: urls.length }
  }
}
