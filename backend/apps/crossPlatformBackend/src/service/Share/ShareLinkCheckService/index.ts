/**
 * Share 链接健康检测 Service
 *
 * 由管理端接口手动触发（无定时复检），对网盘分享链接逐条探测，
 * 写回 linkStatus / linkCheckedAt / linkCheckReason（不触碰运营状态 status）。
 * 单条间隔 800ms 防风控，逐条写回互不阻塞。
 * 每条检测结果输出 info 级结构化日志（经 dbAppender 批量写入 app_log 表），
 * 携带 httpStatus / finalUrl / 分享标题 / htmlLength 等误判排查证据。
 */

import { Op } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'
import seq from '@/config/db'
import { BusinessError } from '@behind/utils'
import { LINK_STATUS } from '@/config/shareEnums'
import { verifyPanLink } from '../LinkCheck/panLinkChecker'
import { info as logInfo, error as logError } from '@/config/log4j'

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

  async trigger(input: TriggerLinkCheckInput): Promise<LinkCheckSummary> {
    const limit = Math.min(Math.max(1, Number(input.limit) || 20), HARD_LIMIT)
    const rows = await this.resolveTargets(input, limit)
    if (rows.length === 0) {
      return { total: 0, valid: 0, invalid: 0, error: 0, items: [] }
    }

    logInfo(`[ShareLinkCheck] 开始检测 ${rows.length} 条链接（scope=${input.ids ? 'ids' : input.scope || 'pending'}）`)

    const items: LinkCheckItemResult[] = []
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
      items.push({
        id: row.id,
        title: row.title,
        platform: row.platform,
        url: row.url,
        linkStatus: result.linkStatus,
        reason: result.reason,
        shareTitle: result.title,
        elapsedMs: result.elapsedMs
      })
      logInfo(
        `[ShareLinkCheck] [${index + 1}/${rows.length}] id=${row.id} platform=${row.platform} ${row.url} => ` +
        `${LINK_STATUS_LABEL[result.linkStatus] ?? result.linkStatus}` +
        `(httpStatus=${result.httpStatus ?? '-'} finalUrl=${result.finalUrl ?? '-'} ` +
        `分享标题=${result.title ?? '-'} htmlLength=${result.htmlLength} 耗时=${result.elapsedMs}ms) ` +
        `判定依据：${result.reason}`
      )
      if (index < rows.length - 1) {
        await new Promise(r => setTimeout(r, REQUEST_INTERVAL_MS))
      }
    }

    const summary: LinkCheckSummary = {
      total: items.length,
      valid: items.filter(i => i.linkStatus === LINK_STATUS.VALID).length,
      invalid: items.filter(i => i.linkStatus === LINK_STATUS.INVALID).length,
      error: items.filter(i => i.linkStatus === LINK_STATUS.ERROR).length,
      items
    }
    logInfo(`[ShareLinkCheck] 检测完成: 有效 ${summary.valid} / 失效 ${summary.invalid} / 异常 ${summary.error}，共 ${summary.total}`)
    return summary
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
