import type { PanCrawlTaskItem } from '@/api/pan-crawl'

const pad2 = (value: number) => String(value).padStart(2, '0')

export const formatTaskTime = (iso: string) => {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

// 任务标题：备注 > 关键词预览 > 模式名，避免定时任务清一色"定时任务触发"无法扫读
export const getTaskTitle = (task: PanCrawlTaskItem) => {
  if (task.remark) return task.remark
  if (Array.isArray(task.keywords) && task.keywords.length > 0) {
    return task.keywords.length > 1 ? `${task.keywords[0]} 等 ${task.keywords.length} 个关键词` : task.keywords[0]
  }
  return task.mode === 'manual' ? '手动关键词任务' : '自动模式任务'
}
