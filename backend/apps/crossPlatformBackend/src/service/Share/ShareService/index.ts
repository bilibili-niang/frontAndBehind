/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 资源管理收敛为纯爬取管线（2026-08-27）：用户自主发布线下线，
 * 保留 列表 / 详情 / 后台状态管理；资源由 PanCrawl 爬取写入，链接健康由 ShareLinkCheckService 维护
 */

import ShareRepository from '@/repository/ShareRepository'
import { SHARE_STATUS, type ShareSourceType } from '@/config/shareEnums'
import { buildShareListWhere } from './query'
import { shareTagService } from '@/service/Share/ShareTagService'
import { BusinessError } from '@behind/utils'
import { Op, literal } from 'sequelize'
import seq from '@/config/db'

/**
 * FR-1 首页文件树门槛过滤（仅 C 端公开列表）：
 * 双层判 SQL NULL 与 JSON null（探测过但 tree=null 的资源如百度 -21 处罚态也算无树）。
 * JSON_EXTRACT 无索引全表扫——当前量级（数百行）可接受，过万需生成列+索引（需求 §3.5）
 */
const HAS_TREE_SQL = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL)`

export default class ShareService {
  private shareRepo: ShareRepository

  constructor() {
    this.shareRepo = new ShareRepository()
  }

  /**
   * 列表（分页 + 筛选 + 排序；公开调用方由 Controller 固定来源和状态）
   *
   * sort 白名单映射（FR-4）：拒绝任意列名防注入；所有排序追加 id 次级键，
   * 保证同值行分页稳定（爬取资源 createdAt 同秒入库大量存在）
   * publicScope（FR-1）：仅 C 端公开列表传 true——附加「有文件树」硬过滤，
   * 管理端不传看全量（无树资源留给管理员补探测/找回码）
   */
  async list(query: {
    current?: number
    size?: number
    keyword?: string
    categoryId?: string
    platform?: string
    status?: number
    linkStatus?: number
    sourceType?: ShareSourceType
    sort?: string
    publicScope?: boolean
    /** 标签 AND 筛选：资源需同时拥有全部给定标签 */
    tagIds?: string[]
  }) {
    const where: any = buildShareListWhere(query)
    if (query.tagIds?.length) {
      const taggedIds = await shareTagService.findShareIdsByAllTags(query.tagIds)
      if (!taggedIds?.length) {
        return { records: [], total: 0, current: query.current || 1, size: query.size || 20, pages: 0 }
      }
      where.id = { [Op.in]: taggedIds }
    }
    if (query.publicScope) {
      where[Op.and] = [literal(HAS_TREE_SQL)]
    }
    const SORT_WHITELIST: Record<string, string> = {
      createdAt: 'createdAt',
      viewCount: 'viewCount',
      updatedAt: 'updatedAt'
    }
    const sortField = query.sort ? SORT_WHITELIST[query.sort] : undefined
    const order: any[] = [[sortField || 'createdAt', 'DESC'], ['id', 'ASC']]

    const page = await this.shareRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where, order }
    )
    // 嵌入标签（一次查询避免 N+1）
    const tagMap = await shareTagService.getTagsForShares((page.records as any[]).map(r => r.id))
    return {
      ...page,
      records: (page.records as any[]).map(r => ({ ...r.get({ plain: true }), tags: tagMap.get(r.id) ?? [] }))
    }
  }

  /** C 端落地页统计（公开）：仅统计上架资源，软删由 paranoid 自动过滤 */
  async stats() {
    return this.shareRepo.stats()
  }

  /** 后台详情（不增加浏览量，保留管理字段） */
  async adminDetail(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    const data = share.toJSON() as any
    return {
      id: data.id,
      title: data.title,
      url: data.url,
      urlHash: data.urlHash,
      platform: data.platform,
      categoryId: data.categoryId,
      extractCode: data.extractCode,
      status: data.status,
      linkStatus: data.linkStatus,
      linkCheckedAt: data.linkCheckedAt,
      linkCheckReason: data.linkCheckReason,
      viewCount: data.viewCount,
      sourceType: data.sourceType,
      taskId: data.taskId,
      searchQuery: data.searchQuery,
      source: data.source,
      fileTree: data.fileTree,
      tmdbMeta: data.tmdbMeta,
      recoveryPages: data.recoveryPages,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      tags: await shareTagService.getShareTags(id)
    }
  }

  /** 详情（viewCount +1 原子操作） */
  async detail(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    if ((share as any).status === SHARE_STATUS.DELETED) {
      throw new BusinessError('分享已被删除', 404)
    }

    // 原子 +1（避免并发覆盖）
    await seq.transaction(async transaction => {
      await (seq.models.Share as any).increment('viewCount', {
        by: 1,
        where: { id },
        transaction
      })
    })

    await share.reload()
    const plain = share.get({ plain: true }) as any
    plain.tags = await shareTagService.getShareTags(id)
    return plain
  }

  /** 后台设置运营状态（强制下架/恢复，替代原用户编辑入口） */
  async adminSetStatus(id: string, status: number) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    return this.shareRepo.update(id, { status } as any)
  }

  /**
   * 后台批量上架/下架（管理端多选操作）
   * 仅允许 ONLINE/OFFLINE 互转；已删除行由 paranoid 条件自然排除，
   * 批量删除是破坏性动作，不开放（单条删除走既有 remove 接口）
   * @returns affected 实际更新行数
   */
  async adminBatchSetStatus(ids: string[], status: number) {
    if (!ids.length) throw new BusinessError('未选择任何记录', 400)
    if (status !== SHARE_STATUS.ONLINE && status !== SHARE_STATUS.OFFLINE) {
      throw new BusinessError('批量操作仅支持上架/下架', 400)
    }
    const affected = await this.shareRepo.updateWhere({ status }, { id: ids, deletedAt: null })
    return { affected }
  }
}

export const shareService = new ShareService()
