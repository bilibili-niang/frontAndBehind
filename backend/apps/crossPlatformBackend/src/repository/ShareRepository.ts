/**
 * Share Repository
 *
 * Story: 1-3-repository-layer (Task 3)
 * 业务方法（搜刮 / 计数维护 / 自动下架）留 ShareService
 */

import { Op, literal } from 'sequelize'
import { BaseRepository } from './BaseRepository'
import Share from '@/schema/share/Share'
import { SHARE_STATUS, SHARE_SOURCE_TYPE, LINK_STATUS } from '@/config/shareEnums'

export default class ShareRepository extends BaseRepository<Share> {
  constructor() {
    super(Share)
  }

  /** 按 where 查单条（service 下沉用：urlHash 预检查 / 分类校验等） */
  async findOneWhere(where: Record<string, any>): Promise<Share | null> {
    return this.model.findOne({ where } as any)
  }

  /** 按 where 更新（service 下沉用：tmdbMeta 快照写 / 定向修数），返回影响行数 */
  async updateWhere(data: Record<string, any>, where: Record<string, any>): Promise<number> {
    const [affected] = await this.model.update(data, { where } as any)
    return affected || 0
  }

  /** 查待 TMDB 富化的行（tmdbMeta 为空且非手动匹配，最新优先；批量富化扫表用） */
  async findNeedEnrichMeta(limit: number): Promise<Share[]> {
    // manualMatch=true 表示等人工处理，自动富化永不触碰——否则这些行占住 createdAt DESC
    // 队头，被 enrichShareLazy 逐条拒绝，触发 batchEnrich 连续失败早停（2026-09-10 实锤 54 条堵队）
    return this.model.findAll({
      where: { tmdbMeta: null, manualMatch: false } as any,
      limit,
      order: [['createdAt', 'DESC']]
    } as any)
  }

  // ========== R3/R5/R6/R7 公开口径查询（2026-09-10） ==========
  //
  // 公开口径约定（C 端浏览）：crawl 来源 + ONLINE 上架 + HAS_TREE 文件树门槛。
  // HAS_TREE 的 SQL/JSON 双判无 ORM 表达，以局部 literal 收敛在本仓储层，
  // Service 层只做业务编排不摸查询细节（backend-service-dev：Service 禁写 SQL）。

  /** 组装公开口径 where（rank/listWorks 等共用） */
  buildPublicScopeWhere(extra: Record<string, any> = {}) {
    // extra 自带 Op.and 时（如 listWorks 的业务筛选）必须与 HAS_TREE 门槛合并，
    // 展开覆盖会让无文件树的下架门槛失守（历史 bug：聚合展示无树资源，版本接口却查不到）
    const { [Op.and]: extraAnd, ...rest } = extra
    const andConditions: any[] = [
      literal(`(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL)`),
    ]
    if (extraAnd != null) {
      andConditions.push(...(Array.isArray(extraAnd) ? extraAnd : [extraAnd]))
    }
    return {
      sourceType: SHARE_SOURCE_TYPE.CRAWL,
      status: SHARE_STATUS.ONLINE,
      ...rest,
      [Op.and]: andConditions,
    }
  }

  /** R6 搜索建议行：标题 LIKE，热度优先 */
  findSuggestRows(keyword: string, limit = 10) {
    return this.model.findAll({
      where: this.buildPublicScopeWhere({ title: { [Op.like]: `%${keyword}%` } }),
      order: [['viewCount', 'DESC'], ['id', 'ASC']],
      limit
    })
  }

  /** R3 作品版本行：同一 tmdbId 的全部在线资源（Sequelize JSON 路径查询） */
  findVersionsByTmdbId(tmdbId: number) {
    return this.model.findAll({
      where: this.buildPublicScopeWhere({ tmdbMeta: { tmdbId } }),
      order: [['viewCount', 'DESC'], ['id', 'ASC']]
    })
  }

  /** R1 换源候选：失效 + 有 tmdbId（脏标题/冷却在 Service 过滤） */
  findResupplyCandidates(limit = 200) {
    return this.model.findAll({
      where: {
        linkStatus: 2,
        sourceType: SHARE_SOURCE_TYPE.CRAWL,
        // Sequelize JSON 路径查询（嵌套对象写法，生成 json_unquote(json_extract(...)) != 'null'）
        tmdbMeta: { tmdbId: { [Op.ne]: null } }
      },
      order: [['linkCheckedAt', 'DESC']],
      limit
    })
  }

  /** R2 追更候选：活链剧集 + 有 tmdbId + 仅 TMDB 来源（轮询排序在 Service）。
   *  source 判定含 SQL NULL 语义（历史数据缺省视为 tmdb），JSON 路径 is null 对 SQL NULL 行
   *  会生成 `IS 'null'` 而漏行，ORM 无等价表达——以局部 literal 收敛在本仓储层兜底 */
  findTvFollowCandidates(limit = 300) {
    return this.model.findAll({
      where: {
        linkStatus: 1,
        sourceType: SHARE_SOURCE_TYPE.CRAWL,
        // Sequelize JSON 路径查询：tmdbMeta->'$.mediaType' = 'tv'
        tmdbMeta: { mediaType: 'tv', tmdbId: { [Op.ne]: null } },
        [Op.and]: [
          literal(`(JSON_EXTRACT(tmdbMeta, '$.source') IS NULL OR JSON_EXTRACT(tmdbMeta, '$.source') = 'tmdb')`)
        ]
      },
      order: [['updatedAt', 'DESC']],
      limit
    })
  }

  /** 按 ID 集合查未软删行（管理端多选批量富化用） */
  async findWhereIn(ids: string[]): Promise<Share[]> {
    return this.model.findAll({ where: { id: ids, deletedAt: null } as any })
  }

  /** C 端落地页统计：上架总数 / 覆盖平台数 / 已匹配影视条目数（paranoid 自动滤软删） */
  async stats(): Promise<{ totalShares: number; platformCount: number; movieCount: number }> {
    const where = { status: SHARE_STATUS.ONLINE }
    const [totalShares, platformCount, movieCount] = await Promise.all([
      this.model.count({ where } as any),
      this.model.count({ where, distinct: true, col: 'platform' } as any),
      this.model.count({ where: { ...where, tmdbMeta: { [Op.not]: null } } } as any)
    ])
    return { totalShares, platformCount, movieCount }
  }

  /** SEO sitemap 资源清单：爬取 + 上架 + 非失效（死链不进 sitemap），热度优先 */
  async listSitemapShares(limit = 5000): Promise<Array<{ id: string; updatedAt: Date | null }>> {
    return this.model.findAll({
      attributes: ['id', 'updatedAt'],
      where: {
        sourceType: SHARE_SOURCE_TYPE.CRAWL,
        status: SHARE_STATUS.ONLINE,
        linkStatus: { [Op.ne]: LINK_STATUS.INVALID }
      },
      order: [['viewCount', 'DESC']],
      limit,
      raw: true
    } as any)
  }

  /**
   * R11 异常资源分页（健康度缺口下钻，口径与 ShareHealthService.collectMetrics 冻结一致）。
   * abnormalType: invalid=失效 / error=检测异常 / unchecked=未检测 / liveNoTree=活链无树 /
   * tmdbMissing=TMDB缺失 / notFoundStale=notFound超期
   */
  findAbnormalPage(
    abnormalType: string,
    page: { current: number; size: number },
    extra: { platform?: string; keyword?: string } = {}
  ) {
    const andConditions: any[] = []
    if (extra.platform) andConditions.push({ platform: extra.platform })
    if (extra.keyword) andConditions.push({ title: { [Op.like]: `%${extra.keyword}%` } })

    switch (abnormalType) {
      case 'invalid':
        andConditions.push({ linkStatus: 2 })
        break
      case 'error':
        andConditions.push({ linkStatus: 3 })
        break
      case 'unchecked':
        andConditions.push({ linkStatus: 0 })
        break
      case 'liveNoTree':
        andConditions.push(
          { linkStatus: 1 },
          literal(`NOT (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL)`)
        )
        break
      case 'tmdbMissing':
        andConditions.push(
          { sourceType: 'crawl' },
          { tmdbMeta: null },
          literal(`(manualMatch = 0 OR manualMatch IS NULL)`)
        )
        break
      case 'notFoundStale':
        andConditions.push(
          { sourceType: 'crawl' },
          literal(`JSON_EXTRACT(tmdbMeta, '$.notFound') = true`),
          literal(`JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.retrievedAt')) < DATE_SUB(NOW(), INTERVAL 7 DAY)`)
        )
        break
      default:
        throw new Error(`未知异常类型: ${abnormalType}`)
    }

    const where = andConditions.length === 1 ? andConditions[0] : { [Op.and]: andConditions }
    return this.model.findAndCountAll({
      where,
      order: [['updatedAt', 'DESC']],
      offset: (page.current - 1) * page.size,
      limit: page.size
    })
  }
}
