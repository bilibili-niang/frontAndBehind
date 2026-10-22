/**
 * 创建自动爬取任务节点（业务方法节点，2026-10-22 拆分自 panCrawl 整节点）：
 * 单一逻辑 = panCrawlService.createTask('system', auto 模式)（内部自动异步启动）。
 * 参数与 job 的 PanCrawlConfig 一致（静态/动态引用均可）。输出 { taskId }。
 */
import type { NodeExecutor } from '../types'
import { panCrawlService } from '@/service/PanCrawl/PanCrawlService'

export const panCrawlCreateTaskNode: NodeExecutor = {
  type: 'panCrawlCreateTask',
  name: '创建自动爬取任务',
  icon: 'ThunderboltOutlined',
  group: 'business',
  outputHint: '{ taskId }（auto 模式，创建即异步启动）',
  configSchema: [
    { key: 'pageLimit', label: '每关键词翻页数', type: 'number', defaultValue: 1 },
    { key: 'searchSuffix', label: '搜索后缀', type: 'text', placeholder: '可选' },
    { key: 'keywordSources', label: '关键词来源', type: 'textarea', placeholder: '可选，JSON 数组' },
    { key: 'doubanTags', label: '豆瓣标签', type: 'text', placeholder: '可选，逗号分隔' }
  ],
  async run(ctx) {
    const task = await panCrawlService.createTask('system', {
      mode: 'auto',
      pageLimit: Number(ctx.config.pageLimit) || 1,
      searchSuffix: ctx.config.searchSuffix || undefined,
      keywordSources: ctx.config.keywordSources || undefined,
      doubanTags: ctx.config.doubanTags || undefined,
      remark: '工作流触发'
    } as never)
    return { taskId: (task as any)?.id ?? null }
  }
}
