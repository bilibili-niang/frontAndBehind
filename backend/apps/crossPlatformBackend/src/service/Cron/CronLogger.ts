/**
 * 定时任务日志工具类（文件 + 数据库双写）
 *
 * 功能：
 * - 将任务执行日志输出到 cron.log 文件（便于 tail -f 实时监控）
 * - 同时将结构化记录写入 cron_log 表（便于前端展示和统计）
 */

import { cron as cronLog } from '@/config/log4j'
import CronLogRepository from '@/repository/CronLogRepository'

export type CronLogLevel = 'start' | 'step' | 'success' | 'failed' | 'skip'

export interface CronLogEntry {
  jobId: string
  jobName: string
  jobType: string
  triggerType: string
  level: CronLogLevel
  message: string
  data?: any
  duration?: number
  error?: Error | string
}

const logRepo = new CronLogRepository()

/** 格式化日志前缀 */
function formatPrefix(entry: CronLogEntry): string {
  return `[CRON] [${entry.level.toUpperCase()}] jobId=${entry.jobId} jobName=${entry.jobName}`
}

/** 格式化数据为字符串 */
function formatData(data: any): string {
  if (!data) return ''
  if (typeof data === 'string') return data
  try {
    return JSON.stringify(data)
  } catch {
    return String(data)
  }
}

/**
 * 输出任务执行日志（文件 + 数据库双写）
 *
 * @example
 * // 任务开始
 * logCron({ jobId: '1', jobName: '网盘爬取', jobType: 'panCrawl', triggerType: 'scheduled', level: 'start', message: '开始执行' })
 *
 * // 执行步骤
 * logCron({ jobId: '1', jobName: '网盘爬取', jobType: 'panCrawl', triggerType: 'scheduled', level: 'step', message: '获取关键词 10 个' })
 *
 * // 执行成功
 * logCron({ jobId: '1', jobName: '网盘爬取', jobType: 'panCrawl', triggerType: 'scheduled', level: 'success', message: '执行完成', data: { linksFound: 25 }, duration: 120 })
 */
export async function logCron(entry: CronLogEntry): Promise<void> {
  const prefix = formatPrefix(entry)
  const dataStr = formatData(entry.data)
  const durationStr = entry.duration !== undefined ? ` duration=${entry.duration}s` : ''

  // 1. 输出到 cron.log 文件
  switch (entry.level) {
    case 'start':
      cronLog(`${prefix} ${entry.message} trigger=${entry.triggerType}`)
      break
    case 'step':
      cronLog(`${prefix} ${entry.message}${dataStr ? ` ${dataStr}` : ''}`)
      break
    case 'success':
      cronLog(`${prefix} ${entry.message}${durationStr}${dataStr ? ` ${dataStr}` : ''}`)
      break
    case 'failed':
      cronLog(`${prefix} ${entry.message}${durationStr} error=${entry.error || '未知错误'}`)
      break
    case 'skip':
      cronLog(`${prefix} ${entry.message} (跳过)`)
      break
  }

  // 2. 写入数据库（仅 start/success/failed 写完整记录，step 不写库避免刷屏）
  if (entry.level === 'start') {
    // 生成 32 字符的 id（取 jobId 前16位 + 时间戳 base36 后16位）
    const timestamp = Date.now().toString(36)
    const logId = `${entry.jobId.slice(0, 16)}${timestamp.padStart(16, '0')}`.slice(0, 32)
    await logRepo.create({
      id: logId,
      jobId: entry.jobId,
      jobName: entry.jobName,
      jobType: entry.jobType,
      triggerType: entry.triggerType,
      status: 'running',
      message: entry.message,
      startedAt: new Date()
    } as any).catch(err => {
      cronLog(`[CRON] 写入数据库日志失败: ${err.message}`)
    })
  }
}

/**
 * 更新任务执行结果（数据库记录）
 *
 * 在任务执行完成后调用，更新 cron_log 表的状态和结果
 */
export async function updateCronLogResult(
  logId: string,
  status: 'success' | 'failed',
  message: string,
  result?: any,
  duration?: number,
  error?: string
): Promise<void> {
  await logRepo.update(logId, {
    status,
    message,
    result: result ?? null,
    duration: duration ?? null,
    errorMessage: error ?? null,
    finishedAt: new Date()
  } as any).catch(err => {
    cronLog(`[CRON] 更新数据库日志失败: ${err.message}`)
  })
}

/**
 * 创建任务执行日志记录（返回 logId 用于后续更新）
 */
export async function createCronLog(
  jobId: string,
  jobName: string,
  jobType: string,
  triggerType: string
): Promise<string> {
  // 生成 32 字符的 id（取 jobId 前16位 + 时间戳后16位）
  const timestamp = Date.now().toString(36) // base36 更短
  const logId = `${jobId.slice(0, 16)}${timestamp.padStart(16, '0')}`.slice(0, 32)
  await logRepo.create({
    id: logId,
    jobId,
    jobName,
    jobType,
    triggerType,
    status: 'running',
    startedAt: new Date()
  } as any)
  return logId
}
