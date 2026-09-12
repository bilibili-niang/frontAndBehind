/**
 * 资源健康度日报 Service（R11）
 *
 * 口径冻结：.docs/09-10/攒点工具需求开发文档.md §3.1（蓝本 .temp/share-meta-backfill/stat-meta-gaps.mts）。
 * 统计走原生 SQL（JSON_EXTRACT 无 ORM 映射；share 为 paranoid 表，手动带 deletedAt IS NULL）。
 * statDate 由应用层按 Asia/Shanghai 日界计算——服务器 MySQL 时区为 UTC-8，不可依赖 DB NOW()（MEMORY: server-db-timezone-utc8）。
 */
import { Op } from 'sequelize'
import seq from '@/config/db'
import ShareHealthSnapshotRepository from '@/repository/ShareHealthSnapshotRepository'
import ShareRepository from '@/repository/ShareRepository'
import { info as logInfo } from '@/config/log4j'

/** 与 ShareService/index.ts HAS_TREE_SQL 同口径：SQL NULL 与 JSON null 双判 */
const HAS_TREE_SQL = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL)`

export interface HealthMetrics {
  total: number
  bySourceType: { crawl: number; manual: number }
  byPlatform: Array<{ platform: string; total: number; valid: number; hasTree: number; hasMeta: number }>
  linkStatus: { unchecked: number; valid: number; invalid: number; error: number }
  rates: { invalidRate: number; extractRate: number; treeRate: number; tmdbRate: number }
  gaps: { tmdbMissing: number; notFoundStale: number; liveNoTree: number }
}

const pct = (num: number, den: number): number => (den === 0 ? 0 : Math.round((num / den) * 1000) / 10)

export default class ShareHealthService {
  private snapshotRepo = new ShareHealthSnapshotRepository()
  private shareRepo = new ShareRepository()

  /** 采集当日全量指标（只读，幂等） */
  async collectMetrics(): Promise<HealthMetrics> {
    // 平台分布 + 各平台内 valid/hasTree/hasMeta 一次查完
    const [byPlatformRows]: any = await seq.query(`
      SELECT platform,
             COUNT(*) AS total,
             SUM(linkStatus = 1) AS valid,
             SUM(${HAS_TREE_SQL}) AS hasTree,
             SUM(tmdbMeta IS NOT NULL) AS hasMeta
        FROM share WHERE deletedAt IS NULL GROUP BY platform ORDER BY total DESC`)

    const total = byPlatformRows.reduce((s: number, r: any) => s + Number(r.total), 0)
    const valid = byPlatformRows.reduce((s: number, r: any) => s + Number(r.valid), 0)
    const hasTree = byPlatformRows.reduce((s: number, r: any) => s + Number(r.hasTree), 0)
    const hasMeta = byPlatformRows.reduce((s: number, r: any) => s + Number(r.hasMeta), 0)

    // linkStatus 分布 + 来源分布 + 有码数
    const [statusRows]: any = await seq.query(
      `SELECT linkStatus, COUNT(*) AS c FROM share WHERE deletedAt IS NULL GROUP BY linkStatus`
    )
    const [sourceRows]: any = await seq.query(
      `SELECT sourceType, COUNT(*) AS c FROM share WHERE deletedAt IS NULL GROUP BY sourceType`
    )
    const [extractRows]: any = await seq.query(
      `SELECT COUNT(*) AS c FROM share WHERE deletedAt IS NULL AND extractCode IS NOT NULL AND extractCode != ''`
    )

    const statusMap = new Map<number, number>(statusRows.map((r: any) => [Number(r.linkStatus), Number(r.c)]))

    // 可行动缺口（照 stat-meta-gaps.mts 口径）
    const [gapRows]: any = await seq.query(`
      SELECT
        (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND sourceType = 'crawl'
           AND tmdbMeta IS NULL AND (manualMatch = 0 OR manualMatch IS NULL)) AS tmdbMissing,
        (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND sourceType = 'crawl'
           AND JSON_EXTRACT(tmdbMeta, '$.notFound') = true
           AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.retrievedAt')) < DATE_SUB(NOW(), INTERVAL 7 DAY)) AS notFoundStale,
        (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND linkStatus = 1 AND NOT ${HAS_TREE_SQL}) AS liveNoTree
    `)

    const invalid = statusMap.get(2) || 0

    return {
      total,
      bySourceType: {
        crawl: Number(sourceRows.find((r: any) => r.sourceType === 'crawl')?.c || 0),
        manual: Number(sourceRows.find((r: any) => r.sourceType === 'manual')?.c || 0)
      },
      byPlatform: byPlatformRows.map((r: any) => ({
        platform: String(r.platform),
        total: Number(r.total),
        valid: Number(r.valid),
        hasTree: Number(r.hasTree),
        hasMeta: Number(r.hasMeta)
      })),
      linkStatus: {
        unchecked: statusMap.get(0) || 0,
        valid,
        invalid,
        error: statusMap.get(3) || 0
      },
      rates: {
        invalidRate: pct(invalid, total),
        extractRate: pct(Number(extractRows[0].c), total),
        treeRate: pct(hasTree, total),
        tmdbRate: pct(hasMeta, total)
      },
      gaps: {
        tmdbMissing: Number(gapRows[0].tmdbMissing),
        notFoundStale: Number(gapRows[0].notFoundStale),
        liveNoTree: Number(gapRows[0].liveNoTree)
      }
    }
  }

  /** 采集并 upsert 当天快照（幂等：同日重跑刷新） */
  async takeSnapshot(): Promise<{ statDate: string; metrics: HealthMetrics; reused: boolean }> {
    const statDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
    const metrics = await this.collectMetrics()
    const existing = await this.snapshotRepo.upsertByDate(statDate, metrics)
    logInfo(`[ShareHealthService] 健康度快照已落库 ${statDate}: total=${metrics.total} invalidRate=${metrics.rates.invalidRate}%`)
    return { statDate, metrics, reused: !!(existing as any).createdAt }
  }

  /** 管理端趋势分页（可按统计日期范围筛选） */
  async listSnapshots(
    current: number,
    size: number,
    filter: { statDateFrom?: string; statDateTo?: string } = {}
  ) {
    const where: Record<string, any> = {}
    if (filter.statDateFrom || filter.statDateTo) {
      const cond: Record<string, string> = {}
      if (filter.statDateFrom) cond[Op.gte] = filter.statDateFrom
      if (filter.statDateTo) cond[Op.lte] = filter.statDateTo
      where.statDate = cond
    }
    return this.snapshotRepo.paginateDesc(current, size, where)
  }

  /**
   * 异常资源分页（缺口下钻清单，实时口径与快照指标一致）
   * abnormalType: invalid / error / unchecked / liveNoTree / tmdbMissing / notFoundStale
   */
  async listAbnormal(
    abnormalType: string,
    current: number,
    size: number,
    extra: { platform?: string; keyword?: string } = {}
  ) {
    const { rows, count } = await this.shareRepo.findAbnormalPage(abnormalType, { current, size }, extra)
    return {
      records: (rows as any[]).map(r => {
        const plain = r.get({ plain: true }) as any
        return {
          id: plain.id,
          title: plain.title,
          platform: plain.platform,
          url: plain.url,
          linkStatus: plain.linkStatus,
          linkCheckReason: plain.linkCheckReason,
          extractCode: plain.extractCode,
          sourceType: plain.sourceType,
          tmdbTitle: plain.tmdbMeta?.title ?? null,
          tmdbNotFound: plain.tmdbMeta?.notFound ?? false,
          manualMatched: plain.tmdbMeta?.manualMatched ?? false,
          updatedAt: plain.updatedAt
        }
      }),
      total: count,
      current,
      size
    }
  }

  /** 最新一条（无则现场采集一份不落库，管理端首访也有数据） */
  async latest(): Promise<{ statDate: string; metrics: HealthMetrics; persisted: boolean }> {
    const row = await this.snapshotRepo.findLatest()
    if (row) {
      return { statDate: (row as any).statDate, metrics: (row as any).metrics, persisted: true }
    }
    const metrics = await this.collectMetrics()
    const statDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
    return { statDate, metrics, persisted: false }
  }
}

export const shareHealthService = new ShareHealthService()
