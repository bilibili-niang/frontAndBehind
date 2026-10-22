import { formatDate } from '@pkg/core'
import type { PanCrawlTaskItem } from '@/api/pan-crawl'

export const formatTaskTime = (iso: string) => formatDate(iso, 'YYYY-MM-DD HH:mm')

// 任务标题：备注 > 关键词预览 > 模式名，避免定时任务清一色"定时任务触发"无法扫读
export const getTaskTitle = (task: PanCrawlTaskItem) => {
  if (task.remark) return task.remark
  if (Array.isArray(task.keywords) && task.keywords.length > 0) {
    return task.keywords.length > 1 ? `${task.keywords[0]} 等 ${task.keywords.length} 个关键词` : task.keywords[0]
  }
  return task.mode === 'manual' ? '手动关键词任务' : '自动模式任务'
}
