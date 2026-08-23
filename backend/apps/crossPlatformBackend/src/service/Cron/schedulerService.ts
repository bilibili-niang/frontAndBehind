/**
 * 进程内调度器（实装版）
 *
 * Story: ENG-201
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.5
 *
 * 取代 service/Cron/index.ts 的占位实现：
 *   - 任务注册表（Map）
 *   - 单例 + start()/stop()
 *   - 内置 3 个 Share 任务：
 *       1. shareOfflineExpireTask：每天 02:00（24h 间隔实现）
 *       2. shareReportThresholdTask：每 30 分钟
 *       3. shareCategoryStatsTask：每小时
 *
 * 设计原则：
 *   - 零依赖（仅 setInterval）
 *   - 任务执行失败不阻塞下一个 tick
 *   - handler 必须幂等（DB 状态机校验）
 *   - 启停幂等：start 多次不会启动多份，stop 后 start 可以恢复
 */

import { info, error as logError } from '@/config/log4j'
import { shareService } from '@/service/Share/ShareService'
import seq from '@/config/db'
import { SHARE_STATUS } from '@/config/shareEnums'
import { Op } from 'sequelize'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

type TaskHandler = () => Promise<void> | void

interface ScheduledTask {
  name: string
  intervalMs: number
  handler: TaskHandler
  enabled: boolean
  timer?: NodeJS.Timeout
}

class SchedulerService {
  private tasks = new Map<string, ScheduledTask>()
  private running = false

  register(name: string, intervalMs: number, handler: TaskHandler, enabled = true) {
    this.tasks.set(name, { name, intervalMs, handler, enabled })
    info(`[scheduler] task registered: ${name} intervalMs=${intervalMs} enabled=${enabled}`)
  }

  start() {
    if (this.running) {
      info('[scheduler] already running, skip start')
      return
    }
    this.running = true
    for (const task of this.tasks.values()) {
      if (!task.enabled) continue
      this.scheduleNext(task)
    }
    info(`[scheduler] started, ${this.tasks.size} tasks registered`)
  }

  stop() {
    if (!this.running) return
    for (const task of this.tasks.values()) {
      if (task.timer) {
        clearInterval(task.timer)
        task.timer = undefined
      }
    }
    this.running = false
    info('[scheduler] stopped')
  }

  private scheduleNext(task: ScheduledTask) {
    if (task.timer) clearInterval(task.timer)
    task.timer = setInterval(async () => {
      try {
        await task.handler()
      } catch (err) {
        logError(`[scheduler] task "${task.name}" failed:`, err)
      }
    }, task.intervalMs)
    task.timer.unref?.()
  }

  /** 测试用：列出当前所有任务 */
  list(): Array<{ name: string; intervalMs: number; enabled: boolean; running: boolean }> {
    return Array.from(this.tasks.values()).map((t) => ({
      name: t.name,
      intervalMs: t.intervalMs,
      enabled: t.enabled,
      running: !!t.timer
    }))
  }
}

export const schedulerService = new SchedulerService()

// ============================================================================
// 内置任务定义
// ============================================================================

/**
 * 任务 1：长期无访问 share 自动下架（每 24h）
 *
 * 判定：viewCount === 0 且 createdAt < now - 30d 且 status === 0
 * 实现：仅用 ORM 表达式判定一次，避免 N+1
 */
async function shareOfflineExpireTask() {
  const cutoff = new Date(Date.now() - 30 * DAY)
  const ShareModel = seq.models.Share as any
  const [count] = await ShareModel.update(
    { status: SHARE_STATUS.OFFLINE },
    {
      where: {
        status: SHARE_STATUS.ONLINE,
        viewCount: 0,
        createdAt: { [Op.lt]: cutoff } as any
      }
    }
  )
  if (count > 0) info(`[scheduler] shareOfflineExpireTask 下架 ${count} 条`)
}

/**
 * 任务 2：举报阈值自动下架（每 30 分钟）
 */
async function shareReportThresholdTask() {
  const ShareModel = seq.models.Share as any
  const [count] = await ShareModel.update(
    { status: SHARE_STATUS.OFFLINE },
    {
      where: {
        status: SHARE_STATUS.ONLINE,
        reportCount: { [Op.gte]: 10 } as any
      }
    }
  )
  if (count > 0) info(`[scheduler] shareReportThresholdTask 下架 ${count} 条`)
}

/**
 * 任务 3：分类统计（每小时）
 *
 * 当前为占位：仅打日志 + 输出总数；后续接 shareCategoryService.refresh
 */
async function shareCategoryStatsTask() {
  const ShareModel = seq.models.Share as any
  const total = await ShareModel.count()
  info(`[scheduler] shareCategoryStatsTask 当前 share 总数 ${total}`)
  // TODO: 接入 shareCategoryService.refresh()，更新分类表 shareCount 字段
}

/**
 * 注册内置任务
 */
export function registerBuiltinTasks() {
  schedulerService.register('shareOfflineExpireTask', DAY, shareOfflineExpireTask)
  schedulerService.register('shareReportThresholdTask', 30 * 60 * 1000, shareReportThresholdTask)
  schedulerService.register('shareCategoryStatsTask', HOUR, shareCategoryStatsTask)
}

// 让 TS 不报"未使用"
void shareService