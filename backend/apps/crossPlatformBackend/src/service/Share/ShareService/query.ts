import { Op, literal } from 'sequelize'
import { SHARE_SOURCE_TYPE, TMDB_GENRE_WHITELIST } from '@/config/shareEnums'
import type { ShareSourceType } from '@/config/shareEnums'

export type ShareListQuery = {
  keyword?: string
  categoryId?: string
  platform?: string
  status?: number
  linkStatus?: number
  sourceType?: ShareSourceType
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
    sourceType: query.sourceType ?? SHARE_SOURCE_TYPE.CRAWL
  }

  if (query.status !== undefined) where.status = query.status
  if (query.categoryId) where.categoryId = query.categoryId
  if (query.platform) where.platform = query.platform
  if (query.linkStatus !== undefined) where.linkStatus = query.linkStatus
  // R6：keyword 同时匹配中文标题与 TMDB 外文原名（originalTitle LIKE 走 literal，需转义特殊字符）
  if (query.keyword?.trim()) {
    const kw = query.keyword.trim()
    const escaped = kw.replace(/[\\"'%_]/g, ch => `\\${ch}`)
    where[Op.or] = [
      { title: { [Op.like]: `%${kw}%` } },
      literal(`JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.originalTitle')) LIKE '%${escaped}%'`)
    ]
  }

  // R5 TMDB 元数据筛选（JSON_EXTRACT 无索引全表扫——量级数百行可接受，过万需生成列，同 HAS_TREE 结论）
  const jsonConds: string[] = []
  // genre 走白名单：防 LIKE 注入，同时保证与前端下拉一致（genres 落库为 zh-CN 名称数组）
  const genre = query.genre?.trim()
  if (genre && (TMDB_GENRE_WHITELIST as readonly string[]).includes(genre)) {
    jsonConds.push(`JSON_EXTRACT(tmdbMeta, '$.genres') LIKE '%"${genre}"%'`)
  }
  // 年份为 Number 强转后的安全值，可直接内插
  const yearFrom = Math.floor(Number(query.yearFrom))
  if (Number.isFinite(yearFrom) && yearFrom > 1900) jsonConds.push(`JSON_EXTRACT(tmdbMeta, '$.year') >= ${yearFrom}`)
  const yearTo = Math.floor(Number(query.yearTo))
  if (Number.isFinite(yearTo) && yearTo > 1900) jsonConds.push(`JSON_EXTRACT(tmdbMeta, '$.year') <= ${yearTo}`)
  if (jsonConds.length) where[Op.and] = jsonConds.map(c => literal(c))

  return where
}
