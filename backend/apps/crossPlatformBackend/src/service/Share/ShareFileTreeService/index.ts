/**
 * Share 文件树刷新 Service（2026-09-12）
 *
 * 管理端「更新文件树」操作：对指定资源重新探测网盘分享的文件树，
 * 只写回 share.fileTree 列（不触碰 linkStatus / linkCheckedAt / linkCheckReason
 * 等健康字段，不污染链接检测统计）。
 *
 * 探测复用 verifyPanLink(fetchTree: true)（与链接检测同一入口，平台探测器分发），
 * 落库复用 buildFileTreeColumn（与链接检测顺带刷树同一格式，防两处漂移）。
 * 任务模型与 ShareLinkCheckService 同构：startJob 秒回 jobId，逐条进度经 WS 推送
 * （share:file-tree-refresh:{jobId}:progress / :finished），全局单任务防挤占。
 */

import { randomUUID } from 'node:crypto'
import { Op, literal } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'
import { verifyPanLink } from '../LinkCheck/panLinkChecker'
import { buildFileTreeColumn } from '../LinkCheck/fileTreeColumn'
import { info as logInfo, error as logError } from '@/config/log4j'
import { realtimeEventBus } from '@/realtime/eventBus'
import { createShareFileTreeRefreshEventKey } from '@/realtime/eventKey'

export interface FileTreeRefreshInput {
  /** 精确指定资源 ID 列表（优先于 scope） */
  ids?: string[]
  /** scope=stale：重刷探测时间早于 before 的旧树（仅活链），用于树逻辑升级后的存量修复 */
  scope?: 'stale'
  /** stale 模式的平台过滤（如 BAIDU），缺省全平台 */
  platform?: string
  /** stale 模式的探测时间阈值（YYYY-MM-DD，缺省 7 天前） */
  before?: string
}

export interface FileTreeRefreshJobStart {
  /** 空 jobId = 没有可处理的条目，不会启动任务 */
  jobId: string
  total: number
  /** true = 已有任务在跑，复用了该 jobId */
  reused: boolean
}

/** 单条刷新结果 */
export interface FileTreeRefreshItemResult {
  id: string
  title: string
  platform: string
  /** true = 本次探测到树并已写入 */
  updated: boolean
  /** 树是否被预算/上限截断 */
  truncated: boolean
  /** 平台直出的文件+目录总数（树截断时以此为准） */
  fileCount: number | null
  /** 未探测到树的原因（失效/需提取码/探测异常等） */
  reason: string
}

/** share:file-tree-refresh:{jobId}:progress 事件负载 */
export interface FileTreeRefreshProgressPayload {
  jobId: string
  current: number
  total: number
  item: FileTreeRefreshItemResult
  summary: { updated: number; unchanged: number; failed: number }
}

/** share:file-tree-refresh:{jobId}:finished 事件负载 */
export interface FileTreeRefreshSummary {
  total: number
  updated: number
  unchanged: number
  failed: number
  items: FileTreeRefreshItemResult[]
}

interface FileTreeRefreshJobState {
  jobId: string
  total: number
  done: number
  updated: number
  unchanged: number
  failed: number
  status: 'running' | 'finished'
  items: FileTreeRefreshItemResult[]
}

/** 单次条目上限：ids 模式与链接检测一致；stale 批刷放宽（异步串行 + 限频，后台跑） */
const HARD_LIMIT = 50
const STALE_HARD_LIMIT = 500
/** 条目间隔防风控（与 ShareLinkCheckService.REQUEST_INTERVAL_MS 对齐） */
const REQUEST_INTERVAL_MS = 800

export default class ShareFileTreeService {
  private shareRepo = new ShareRepository()
  private activeJob: FileTreeRefreshJobState | null = null

  /** stale 目标解析：活链 + fileTree 非空 + probedAt 早于 before（可选平台过滤），旧树优先 */
  private async resolveStaleRows(input: FileTreeRefreshInput): Promise<Array<{ id: string; title: string; platform: string; url: string; extractCode: string | null }>> {
    const rawBefore = (input.before || '').trim()
    // 字符串比较可行：probedAt 存 ISO 字符串，'2026-09-07T..' < '2026-09-08'
    const before = /^\d{4}-\d{2}-\d{2}$/.test(rawBefore)
      ? rawBefore
      : new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10)
    const rows = (await this.shareRepo.model.findAll({
      where: {
        deletedAt: null,
        linkStatus: 1,
        ...(input.platform ? { platform: String(input.platform).toUpperCase() } : {}),
        [Op.and]: [
          literal(`fileTree IS NOT NULL`),
          literal(`JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.probedAt')) < '${before}'`),
        ],
      },
      order: [[literal(`JSON_EXTRACT(fileTree, '$.probedAt')`), 'ASC']],
      limit: STALE_HARD_LIMIT,
    })) as any[]
    return rows.map(r => r.get({ plain: true }) as any)
  }

  /** 启动异步刷新任务：立即返回 jobId，逐条进度经 WS 推送（全局单任务，重复触发复用） */
  async startJob(input: FileTreeRefreshInput): Promise<FileTreeRefreshJobStart> {
    if (this.activeJob?.status === 'running') {
      return { jobId: this.activeJob.jobId, total: this.activeJob.total, reused: true }
    }

    let rows: Array<{ id: string; title: string; platform: string; url: string; extractCode: string | null }>
    if (!input.ids?.length && input.scope === 'stale') {
      rows = await this.resolveStaleRows(input)
    } else {
      const ids = (input.ids || []).filter(Boolean).slice(0, HARD_LIMIT)
      if (ids.length === 0) return { jobId: '', total: 0, reused: false }
      rows = await this.shareRepo.findWhereIn(ids)
    }
    // 空任务不启动：瞬时结束的 finished 事件会在前端订阅前发布（事件总线无重放），前端会收不到
    if (rows.length === 0) {
      return { jobId: '', total: 0, reused: false }
    }

    const job: FileTreeRefreshJobState = {
      jobId: randomUUID(),
      total: rows.length,
      done: 0,
      updated: 0,
      unchanged: 0,
      failed: 0,
      status: 'running',
      items: []
    }
    this.activeJob = job

    logInfo(`[ShareFileTree] 任务启动 jobId=${job.jobId} 共 ${rows.length} 条（scope=${input.ids?.length ? 'ids' : input.scope || 'ids'}）`)
    // 后台执行不阻塞响应；异常时兜底发布 finished，避免订阅方进度提示永久挂起
    void this.runJob(job, rows).catch(async (err: any) => {
      logError(`[ShareFileTree] 任务执行异常 jobId=${job.jobId}: ${err?.message || err}`)
      job.status = 'finished'
      await realtimeEventBus.publish({
        key: createShareFileTreeRefreshEventKey(job.jobId, 'finished'),
        data: {
          total: job.items.length,
          updated: job.updated,
          unchanged: job.unchanged,
          failed: job.failed,
          items: job.items
        }
      }).catch(() => {})
    })

    return { jobId: job.jobId, total: job.total, reused: false }
  }

  /** 逐条串行探测 + 只写 fileTree 列 + 推送进度（条目间隔与链检一致防风控） */
  private async runJob(job: FileTreeRefreshJobState, rows: Array<{ id: string; title: string; platform: string; url: string; extractCode: string | null }>) {
    for (const [index, row] of rows.entries()) {
      let item: FileTreeRefreshItemResult
      try {
        // 与链接检测同一探测入口：fetchTree=true 递归抓树；不携带健康字段语义
        const result = await verifyPanLink(row.url, { extractCode: row.extractCode, fetchTree: true })
        const fileTree = buildFileTreeColumn(result)
        item = {
          id: row.id,
          title: row.title,
          platform: row.platform,
          updated: false,
          truncated: fileTree?.truncated ?? false,
          fileCount: fileTree?.fileCount ?? result.fileCount ?? null,
          reason: result.reason
        }
        // 探测到文件树 → 只刷新 fileTree 列（探测不到保留原值，不覆盖为 null）
        if (fileTree) {
          try {
            await this.shareRepo.update(row.id, { fileTree } as any)
            item.updated = true
            job.updated++
          } catch (err: any) {
            logError(`[ShareFileTree] 写回失败 id=${row.id}: ${err?.message}`)
            job.failed++
          }
        } else {
          job.unchanged++
        }
      } catch (err: any) {
        item = {
          id: row.id,
          title: row.title,
          platform: row.platform,
          updated: false,
          truncated: false,
          fileCount: null,
          reason: `探测异常: ${err?.message || err}`.slice(0, 160)
        }
        job.failed++
      }

      job.items.push(item)
      job.done = index + 1

      logInfo(
        `[ShareFileTree] [${job.done}/${job.total}] id=${row.id} platform=${row.platform} ` +
        `updated=${item.updated} fileCount=${item.fileCount ?? '-'} truncated=${item.truncated}`
      )
      await realtimeEventBus.publish({
        key: createShareFileTreeRefreshEventKey(job.jobId, 'progress'),
        data: {
          jobId: job.jobId,
          current: job.done,
          total: job.total,
          item,
          summary: { updated: job.updated, unchanged: job.unchanged, failed: job.failed }
        } as FileTreeRefreshProgressPayload
      })

      if (index < rows.length - 1) {
        await new Promise(r => setTimeout(r, REQUEST_INTERVAL_MS))
      }
    }

    job.status = 'finished'
    const summary: FileTreeRefreshSummary = {
      total: job.items.length,
      updated: job.updated,
      unchanged: job.unchanged,
      failed: job.failed,
      items: job.items
    }
    logInfo(
      `[ShareFileTree] 任务完成 jobId=${job.jobId} 共 ${summary.total} 条（更新 ${summary.updated} / 无树 ${summary.unchanged} / 失败 ${summary.failed}）`
    )
    await realtimeEventBus.publish({
      key: createShareFileTreeRefreshEventKey(job.jobId, 'finished'),
      data: summary
    })
  }
}

export const shareFileTreeService = new ShareFileTreeService()
