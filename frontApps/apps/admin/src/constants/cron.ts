/** 定时任务状态标签（带颜色） */
export const CRON_STATUS_TAG_LABEL: Record<string, { label: string; color: string }> = {
  idle: { label: '空闲', color: 'green' },
  running: { label: '运行中', color: 'blue' },
  paused: { label: '已暂停', color: 'orange' },
  error: { label: '异常', color: 'red' },
}
