/**
 * Cron 模块入口（向后兼容 + 实装版）
 *
 * Story: ENG-201
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.5
 *
 * 保留 startCrons() 导出以兼容 main.ts 调用；
 * 内部委托给 schedulerService + registerBuiltinTasks()
 *
 * 启用：.env 设置 CRON_ENABLED=true
 */

import { info } from '@/config/log4j'
import { schedulerService, registerBuiltinTasks } from './schedulerService'

let stopped: (() => void) | null = null

export function startCrons() {
  registerBuiltinTasks()
  schedulerService.start()
  stopped = () => schedulerService.stop()
  return stopped
}

export function stopCrons() {
  stopped?.()
  stopped = null
}

export { schedulerService, registerBuiltinTasks } from './schedulerService'

// 进程退出时清理（不阻塞）
function onExit() {
  info('[cron] process exiting, stopping scheduler')
  stopCrons()
}
process.once('SIGINT', onExit)
process.once('SIGTERM', onExit)