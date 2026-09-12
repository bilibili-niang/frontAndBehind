/**
 * SequentialItemJob —— Share 域异步条目任务基类
 *
 * 2026-09-12 从 ShareLinkCheckService / ShareFileTreeService / SharePasscodeRecoveryService /
 * TmdbMetaService 四个逐字重复的任务样板中抽出（审查报告 B1）：
 *   jobId 生成 + 全局单任务锁（running 复用） + 后台执行异常兜底 publish finished + WS publish 小工具。
 * 计数 / progress·finished 负载结构 / 单条处理流程由子类钩子决定——四个任务的
 * summary 结构各自不同（valid/invalid/error vs updated/unchanged vs recovered/skipped vs
 * enriched/notFound/failed），不强行统一，避免参数地狱。
 *
 * 锁语义：state 非空且 status==='running' 视为占用；isRunning + startLocked 配对使用。
 * 兜底语义：runner 抛错时置 finished 并发布 finishedPayload（已完成部分汇总），
 * 避免订阅方进度提示永久挂起（原 TmdbMetaService 异常只 log 不 publish 的分叉已借此修复）。
 */
import { randomUUID } from 'node:crypto'
import { info as logInfo, error as logError } from '@/config/log4j'
import { realtimeEventBus } from '@/realtime/eventBus'

/** startJob 同步返回给前端的任务凭据（进度走 WS）——四个任务同构 */
export interface JobStart {
  /** 空 jobId = 没有待处理条目，不会启动任务 */
  jobId: string
  total: number
  /** true = 已有任务在跑，复用了该 jobId */
  reused: boolean
}

/** 任务内部状态最小集（子类扩展计数/items 等字段） */
export interface JobState {
  jobId: string
  total: number
  done: number
  status: 'running' | 'finished'
}

export abstract class SequentialItemJob<TState extends JobState> {
  /** 当前任务（全局单任务：防重复触发挤占防风控/外部配额节奏） */
  protected state: TState | null = null

  /** 日志前缀，如 '[ShareLinkCheck]' */
  protected abstract readonly logTag: string
  /** WS 事件 key 工厂 */
  protected abstract readonly eventKey: (jobId: string, event: 'progress' | 'finished') => string
  /** 条目间隔毫秒（防风控） */
  protected abstract readonly intervalMs: number

  /** 全局单任务锁：running 中 */
  protected isRunning(): boolean {
    return this.state?.status === 'running'
  }

  /** running 中再次触发的处置：默认复用当前 jobId（需要 409 等语义的任务覆盖本方法） */
  protected onConflictRunning(): JobStart {
    return { jobId: this.state!.jobId, total: this.state!.total, reused: true }
  }

  /** 初始 state（不含 jobId/status，由 startLocked 统一补齐） */
  protected abstract initState(total: number): Omit<TState, 'jobId' | 'status'>

  /** finished 事件负载（正常结束与异常兜底共用同一构造，异常时 items 即已完成部分） */
  protected abstract finishedPayload(state: TState): Record<string, unknown>

  /** 开新任务：生成 jobId + 占锁。空任务由调用方在调用前拦截（返回 jobId=''） */
  protected startLocked(total: number): TState {
    const state = { ...this.initState(total), jobId: randomUUID(), status: 'running' } as TState
    this.state = state
    return state
  }

  /**
   * 后台执行守卫：不阻塞响应；runner 抛错时置 finished 并兜底发布 finished
   * （负载为已完成部分汇总），避免订阅方进度提示永久挂起
   */
  protected guard(state: TState, runner: () => Promise<void>): void {
    void runner().catch(async (err: any) => {
      logError(`${this.logTag} 任务执行异常 jobId=${state.jobId}: ${err?.message || err}`)
      state.status = 'finished'
      await realtimeEventBus.publish({
        key: this.eventKey(state.jobId, 'finished'),
        data: this.finishedPayload(state)
      }).catch(() => {})
    })
  }

  /** 推送逐条进度（publish 失败不影响任务推进） */
  protected async publishProgress(state: TState, data: Record<string, unknown>): Promise<void> {
    await realtimeEventBus.publish({
      key: this.eventKey(state.jobId, 'progress'),
      data
    }).catch(() => {})
  }

  /** 发布任务完成事件 + 完成日志 */
  protected async publishFinished(state: TState, doneLog?: string): Promise<void> {
    state.status = 'finished'
    await realtimeEventBus.publish({
      key: this.eventKey(state.jobId, 'finished'),
      data: this.finishedPayload(state)
    })
    if (doneLog) logInfo(`${this.logTag} ${doneLog}`)
  }

  /** 条目间隔防风控（最后一条由调用方控制不等待） */
  protected async sleep(): Promise<void> {
    await new Promise(r => setTimeout(r, this.intervalMs))
  }
}
