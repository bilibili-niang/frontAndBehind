import { Op } from 'sequelize'
import { PUBLIC_SOURCE_TYPES, TMDB_GENRE_WHITELIST } from '@/config/shareEnums'
import type { ShareSourceType } from '@/config/shareEnums'

/** AI 审查状态白名单（CodeReview 状态机四态 + AiReviewService 流程态） */
export const AI_REVIEW_STATUS_VALUES = [
  'passed', 'unbound', 'suspicious', 'offline_illegal',
  'failed', 'content_blocked', 'deleted_invalid', 'no_tree'
] as const

export type ShareListQuery = {
  keyword?: string
  categoryId?: string
  platform?: string
  status?: number
  linkStatus?: number
  sourceType?: ShareSourceType
  /** 0922 T6.3：AI 审查状态筛选（管理端；'__none__' 表示未审查 NULL，其余走白名单） */
  aiReviewStatus?: string
  /** R5 TMDB 类型筛选（白名单校验通过才生效） */
  genre?: string
  yearFrom?: number
  yearTo?: number
}

export function buildShareListWhere(query: ShareListQuery) {
  const where: Record<string | symbol, unknown> = {
    // status 仅在显式传入时过滤：C 端由 Controller 固定传 ONLINE，
    // 管理端不传则查全量（含已下架/已删除）——禁止在此加默认值，
    // 否则管理端列表丢失非上架记录（历史 bug：下架后从列表消失）
    // sourceType 不传时默认内容资源口径（crawl+import，excel 收录行管理端可见），显式传入则精确过滤
    sourceType: query.sourceType ?? { [Op.in]: [...PUBLIC_SOURCE_TYPES] }
  }

  if (query.status !== undefined) where.status = query.status
  // 0922 T6.3：AI 识别状态（白名单 = CodeReview 状态机 + AiReviewService 流程态的并集）
  if (query.aiReviewStatus === '__none__') where.aiReviewStatus = { [Op.is]: null }
  else if (query.aiReviewStatus && (AI_REVIEW_STATUS_VALUES as readonly string[]).includes(query.aiReviewStatus)) {
    where.aiReviewStatus = query.aiReviewStatus
  }
  if (query.categoryId) where.categoryId = query.categoryId
  if (query.platform) where.platform = query.platform
  if (query.linkStatus !== undefined) where.linkStatus = query.linkStatus
  // R6：keyword 同时匹配中文标题与 TMDB 外文原名（JSON 路径 LIKE 走 ORM 参数化，无需手写转义）
  if (query.keyword?.trim()) {
    const kw = query.keyword.trim()
    where[Op.or] = [
      { title: { [Op.like]: `%${kw}%` } },
      { 'tmdbMeta.originalTitle': { [Op.like]: `%${kw}%` } }
    ]
  }

  // R5 TMDB 元数据筛选（JSON_EXTRACT 无索引全表扫——量级数百行可接受，过万需生成列，同 HAS_TREE 结论）
  // genre 走白名单：保证与前端下拉一致（genres 落库为 zh-CN 名称数组，LIKE 匹配数组整体文本）
  const genre = query.genre?.trim()
  if (genre && (TMDB_GENRE_WHITELIST as readonly string[]).includes(genre)) {
    where['tmdbMeta.genres'] = { [Op.like]: `%"${genre}"%` }
  }
  // 年份为 Number 强转后的安全值；JSON 路径数值比较生成 CAST(json_unquote(...) AS DECIMAL)
  const yearFrom = Math.floor(Number(query.yearFrom))
  const yearTo = Math.floor(Number(query.yearTo))
  if ((Number.isFinite(yearFrom) && yearFrom > 1900) || (Number.isFinite(yearTo) && yearTo > 1900)) {
    const yearRange: Record<symbol, number> = {}
    if (Number.isFinite(yearFrom) && yearFrom > 1900) yearRange[Op.gte] = yearFrom
    if (Number.isFinite(yearTo) && yearTo > 1900) yearRange[Op.lte] = yearTo
    where['tmdbMeta.year'] = yearRange
  }

  return where
}
