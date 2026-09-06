import { Op } from 'sequelize'
import { SHARE_SOURCE_TYPE } from '@/config/shareEnums'
import type { ShareSourceType } from '@/config/shareEnums'

export type ShareListQuery = {
  keyword?: string
  categoryId?: string
  platform?: string
  status?: number
  linkStatus?: number
  sourceType?: ShareSourceType
}

export function buildShareListWhere(query: ShareListQuery) {
  const where: Record<string | symbol, unknown> = {
    // status 仅在显式传入时过滤：C 端由 Controller 固定传 ONLINE，
    // 管理端不传则查全量（含已下架/已删除）——禁止在此加默认值，
    // 否则管理端列表丢失非上架记录（历史 bug：下架后从列表消失）
    sourceType: query.sourceType ?? SHARE_SOURCE_TYPE.CRAWL
  }

  if (query.status !== undefined) where.status = query.status
  if (query.categoryId) where.categoryId = query.categoryId
  if (query.platform) where.platform = query.platform
  if (query.linkStatus !== undefined) where.linkStatus = query.linkStatus
  if (query.keyword?.trim()) where.title = { [Op.like]: `%${query.keyword.trim()}%` }

  return where
}
