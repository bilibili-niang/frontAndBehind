import { Op } from 'sequelize'
import { SHARE_SOURCE_TYPE, SHARE_STATUS } from '@/config/shareEnums'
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
    status: query.status ?? SHARE_STATUS.ONLINE,
    sourceType: query.sourceType ?? SHARE_SOURCE_TYPE.CRAWL
  }

  if (query.categoryId) where.categoryId = query.categoryId
  if (query.platform) where.platform = query.platform
  if (query.linkStatus !== undefined) where.linkStatus = query.linkStatus
  if (query.keyword?.trim()) where.title = { [Op.like]: `%${query.keyword.trim()}%` }

  return where
}
