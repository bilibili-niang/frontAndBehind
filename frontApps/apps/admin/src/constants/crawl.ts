/** 爬取任务状态标签（带颜色） */
export const CRAWL_STATUS_TAG_LABEL: Record<string, { label: string; color: string }> = {
  pending: { label: '待处理', color: 'orange' },
  running: { label: '执行中', color: 'blue' },
  success: { label: '已完成', color: 'green' },
  failed: { label: '失败', color: 'red' },
  canceled: { label: '已取消', color: 'default' }
}
