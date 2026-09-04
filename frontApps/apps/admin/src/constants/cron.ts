import type { StatusTagConfig } from './types'

/** 定时任务状态标签（带颜色） */
export const CRON_STATUS_TAG_LABEL: StatusTagConfig = {
  idle: { label: '空闲', color: 'green' },
  running: { label: '运行中', color: 'blue' },
  paused: { label: '已暂停', color: 'orange' },
  error: { label: '异常', color: 'red' }
}

/** 定时任务日志状态标签（带颜色） */
export const CRON_LOG_STATUS_TAG_LABEL: StatusTagConfig = {
  running: { label: '执行中', color: 'blue' },
  success: { label: '成功', color: 'green' },
  failed: { label: '失败', color: 'red' },
  timeout: { label: '超时', color: 'orange' }
}
