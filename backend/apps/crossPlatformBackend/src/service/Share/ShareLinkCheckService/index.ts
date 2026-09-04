/**
 * Share 链接健康检测 Service
 *
 * 管理端手动触发（无定时复检），对网盘分享链接逐条探测，
 * 写回 linkStatus / linkCheckedAt / linkCheckReason（不触碰运营状态 status）。
 * 单条间隔 800ms 防风控，逐条写回互不阻塞。
 * 每条检测结果输出 info 级结构化日志（经 dbAppender 批量写入 app_log 表），
 * 携带 httpStatus / finalUrl / 分享标题 / htmlLength 等误判排查证据。
 *
 * 2026-09-05 起改为异步任务模型：startJob 立即返回 jobId，检测在后台执行，
 * 逐条进度经 WS 实时推送（share:link-check:{jobId}:progress / :finished），
 * 全局同时只允许一个检测任务，重复触发复用同一 jobId。
 */

import { randomUUID } from 'node:crypto'
import { Op } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'
import seq from '@/config/db'
import { BusinessError } from '@behind/utils'
import { LINK_STATUS } from '@/config/shareEnums'
import { verifyPanLink } from '../LinkCheck/panLinkChecker'
import { info as logInfo, error as logError } from '@/config/log4j'
import { realtimeEventBus } from '@/realtime/eventBus'
import { createShareLinkCheckEventKey } from '@/realtime/eventKey'

export interface TriggerLinkCheckInput {
  /** 精确指定资源 ID（优先于 scope） */
  ids?: string[]
  /** pending=未检测+检测异常重试（默认）；all=全量复检 */
  scope?: 'pending' | 'all'
  /** 单次检测上限，默认 20，硬上限 50（同步接口防超时） */
  limit?: number
}

export interface LinkCheckItemResult {
  id: string
  title: string
  platform: string
  url: string
  linkStatus: number
  reason: string
  /** 检测时抓到的分享标题（实际内容证据） */
  shareTitle: string | null
  elapsedMs: number
}

export interface LinkCheckSummary {
  total: number
  valid: number
  invalid: number
  error: number
  items: LinkCheckItemResult[]
}

/** startJob 同步返回给前端的任务凭据（进度走 WS） */
export interface LinkCheckJobStart {
  /** 空 jobId = 没有待检测条目，不会启动任务 */
  jobId: string
  total: number
  /** true = 已有任务在跑，复用了该 jobId */
  reused: boolean
}

/** share:link-check:{jobId}:progress 事件负载 */
export interface LinkCheckProgressPayload {
  jobId: string
  current: number
  total: number
  item: LinkCheckItemResult
  summary: { valid: number; invalid: number; error: number }
}

/** 任务内部状态 */
interface LinkCheckJobState {
  jobId: string
  total: number
  done: number
  valid: number
  invalid: number
  error: number
  status: 'running' | 'finished'
  items: LinkCheckItemResult[]
}

const HARD_LIMIT = 50
const REQUEST_INTERVAL_MS = 800

/** linkStatus 数值 → 日志可读标签 */
const LINK_STATUS_LABEL: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: '未检测',
  [LINK_STATUS.VALID]: '有效',
  [LINK_STATUS.INVALID]: '失效',
  [LINK_STATUS.ERROR]: '检测异常'
}

export default class ShareLinkCheckService {
  private shareRepo = new ShareRepository()

  /** 当前检测任务（全局单任务：防重复触发挤占防风控节奏） */
  private activeJob: LinkCheckJobState | null = null

  /**
   * 启动异步检测任务：立即返回 jobId，不阻塞 HTTP 请求。
   * 逐条进度经 WS 推送 share:link-check:{jobId}:progress，
   * 结束推送 share:link-check:{jobId}:finished（负载为完整 LinkCheckSummary）。
   */
  async startJob(input: TriggerLinkCheckInput): Promise<LinkCheckJobStart> {
    if (this.activeJob?.status === 'running') {
      return { jobId: this.activeJob.jobId, total: this.activeJob.total, reused: true }
    }

    const limit = Math.min(Math.max(1, Number(input.limit) || 20), HARD_LIMIT)
    const rows = await this.resolveTargets(input, limit)
    // 空任务不启动：瞬时结束的 finished 事件会在前端订阅前发布（事件总线无重放），前端会收不到
    if (rows.length === 0) {
      return { jobId: '', total: 0, reused: false }
    }
    const job: LinkCheckJobState = {
      jobId: randomUUID(),
      total: rows.length,
      done: 0,
      valid: 0,
      invalid: 0,
      error: 0,
      status: 'running',
      items: []
    }
    this.activeJob = job

    logInfo(`[ShareLinkCheck] 任务启动 jobId=${job.jobId} 共 ${rows.length} 条（scope=${input.ids ? 'ids' : input.scope || 'pending'}）`)
    // 后台执行不阻塞响应；异常时兜底发布 finished（带已完成的部分汇总），避免订阅方进度提示永久挂起
    void this.runJob(job, rows).catch(async (err: any) => {
      logError(`[ShareLinkCheck] 任务执行异常 jobId=${job.jobId}: ${err?.message || err}`)
      job.status = 'finished'
      await realtimeEventBus.publish({
        key: createShareLinkCheckEventKey(job.jobId, 'finished'),
        data: {
          total: job.items.length,
          valid: job.valid,
          invalid: job.invalid,
          error: job.error,
          items: job.items
        }
      }).catch(() => {})
    })

    return { jobId: job.jobId, total: job.total, reused: false }
  }

  /** 逐条串行检测 + 写回 + 推送进度（防风控：条目间隔 REQUEST_INTERVAL_MS） */
  private async runJob(job: LinkCheckJobState, rows: Array<{ id: string; title: string; platform: string; url: string; extractCode: string | null }>) {
    for (const [index, row] of rows.entries()) {
      // 夸克等平台传提取码探测真实内容（2026-09-03：修"需提取码"分享被误杀 INVALID）；
      // fetchTree=true 顺带刷新 fileTree 列（LinkCheck 为手动触发的低频管理操作，量 20-50 可承受）
      const result = await verifyPanLink(row.url, { extractCode: row.extractCode, fetchTree: true })
      const payload: Record<string, any> = {
        linkStatus: result.linkStatus,
        linkCheckedAt: new Date(),
        linkCheckReason: result.reason.slice(0, 255)
      }
      // 探测到文件树 → 原子刷新 fileTree（探测不到的保留原值，不覆盖为 null）
      if (result.tree) {
        payload.fileTree = {
          version: 1,
          tree: result.tree,
          fileCount: result.fileCount ?? null,
          totalSize: result.totalSize ?? null,
          probedAt: new Date().toISOString(),
          truncated: result.truncated ?? false
        }
      }
      try {
        await this.shareRepo.update(row.id, payload as any)
      } catch (err: any) {
        logError(`[ShareLinkCheck] 写回失败 id=${row.id}: ${err?.message}`)
      }
      const item: LinkCheckItemResult = {
        id: row.id,
        title: row.title,
        platform: row.platform,
        url: row.url,
        linkStatus: result.linkStatus,
        reason: result.reason,
        shareTitle: result.title,
        elapsedMs: result.elapsedMs
      }
      job.items.push(item)
      job.done = index + 1
      if (result.linkStatus === LINK_STATUS.VALID) job.valid++
      else if (result.linkStatus === LINK_STATUS.INVALID) job.invalid++
      else if (result.linkStatus === LINK_STATUS.ERROR) job.error++

      logInfo(
        `[ShareLinkCheck] [${job.done}/${job.total}] id=${row.id} platform=${row.platform} ${row.url} => ` +
        `${LINK_STATUS_LABEL[result.linkStatus] ?? result.linkStatus}` +
        `(httpStatus=${result.httpStatus ?? '-'} finalUrl=${result.finalUrl ?? '-'} ` +
        `分享标题=${result.title ?? '-'} htmlLength=${result.htmlLength} 耗时=${result.elapsedMs}ms) ` +
        `判定依据：${result.reason}`
      )
      await realtimeEventBus.publish({
        key: createShareLinkCheckEventKey(job.jobId, 'progress'),
        data: {
          jobId: job.jobId,
          current: job.done,
          total: job.total,
          item,
          summary: { valid: job.valid, invalid: job.invalid, error: job.error }
        } as LinkCheckProgressPayload
      })

      if (index < rows.length - 1) {
        await new Promise(r => setTimeout(r, REQUEST_INTERVAL_MS))
      }
    }

    job.status = 'finished'
    const summary: LinkCheckSummary = {
      total: job.items.length,
      valid: job.valid,
      invalid: job.invalid,
      error: job.error,
      items: job.items
    }
    await realtimeEventBus.publish({
      key: createShareLinkCheckEventKey(job.jobId, 'finished'),
      data: summary
    })
    logInfo(`[ShareLinkCheck] 检测完成: 有效 ${summary.valid} / 失效 ${summary.invalid} / 异常 ${summary.error}，共 ${summary.total}`)
  }

  /** 解析检测目标：ids 优先；pending = 未检测(0)+检测异常(3)；all = 全部未软删的网盘分享 */
  private async resolveTargets(input: TriggerLinkCheckInput, limit: number): Promise<Array<{ id: string; title: string; platform: string; url: string; extractCode: string | null }>> {
    const ShareModel = seq.models.Share as any
    const where: any = { deletedAt: null }

    if (input.ids?.length) {
      where.id = { [Op.in]: [...new Set(input.ids)] }
    } else if (input.scope === 'all') {
      // 全量复检，不加条件
    } else {
      where.linkStatus = { [Op.in]: [LINK_STATUS.UNCHECKED, LINK_STATUS.ERROR] }
    }

    const rows = await ShareModel.findAll({
      attributes: ['id', 'title', 'platform', 'url', 'extractCode'],
      where,
      order: [['linkStatus', 'ASC'], ['createdAt', 'DESC']],
      limit
    })
    if (input.ids?.length && rows.length === 0) {
      throw new BusinessError('指定的资源不存在', 404)
    }
    return rows.map((r: any) => ({ id: r.id, title: r.title, platform: r.platform, url: r.url, extractCode: r.extractCode }))
  }
}

export const shareLinkCheckService = new ShareLinkCheckService()
