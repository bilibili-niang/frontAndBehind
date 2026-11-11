/**
 * 市场情报 Repository（市场情报自动化 Workflow，需求 §8 / 附录 C.5）
 *
 * 幂等口径（跟随仓内惯例：无 Model.upsert，改用唯一键 + bulkCreate updateOnDuplicate / find-then-write）：
 * - quotes：uk (tradeDate,direction,symbol,source)，ON DUPLICATE KEY UPDATE 重跑覆盖
 * - news：按 (source,title) 先查后写（绕开 publishedAt NULL 使唯一索引失效的坑），存在则只在跨源确认时补标
 * - outlook：uk (tradeDate,direction,slot)，更新仅覆盖研判字段，回填字段（actualChangePct/hit）永不覆写
 */
import { Op, Sequelize } from 'sequelize'
import { BaseRepository } from './BaseRepository'
import MarketQuoteDaily from '@/schema/market/MarketQuoteDaily'
import MarketNews from '@/schema/market/MarketNews'
import MarketOutlook from '@/schema/market/MarketOutlook'
import MarketEventImpact from '@/schema/market/MarketEventImpact'
import type { NormalizedNews, NormalizedQuote } from '@/service/Workflow/utils/marketParsers/normalize'

export interface OutlookSavePayload {
  tradeDate: string
  direction: string
  slot: string
  benchmarkSymbol: string
  runId?: number | null
  action: string
  amountSuggestion: number | null
  conviction: string
  watchedFocus: unknown
  reasons: string | null
  newsRefs: unknown
  riskNotes: string | null
}

export default class MarketRepository extends BaseRepository<MarketQuoteDaily> {
  constructor() {
    super(MarketQuoteDaily)
  }

  /** 行情批量入库（uk 幂等，重跑覆盖；tradeDate 缺失的行直接丢弃——无日期无法归位） */
  async upsertQuotes(quotes: NormalizedQuote[]): Promise<number> {
    const rows = quotes.filter(q => /^\d{4}-\d{2}-\d{2}$/.test(q.tradeDate))
    if (!rows.length) return 0
    await MarketQuoteDaily.bulkCreate(
      rows.map(q => ({
        tradeDate: q.tradeDate,
        direction: q.direction,
        symbol: q.symbol,
        symbolName: q.symbolName,
        source: q.source,
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        prevClose: q.prevClose,
        changePct: q.changePct,
        volume: q.volume,
        turnover: q.turnover,
        extra: q.extra
      })) as any,
      { updateOnDuplicate: ['symbolName', 'open', 'high', 'low', 'close', 'prevClose', 'changePct', 'volume', 'turnover', 'extra'] }
    )
    return rows.length
  }

  /**
   * 新闻入库：同源同题（source+title）视为同条 —— 存在则仅当本次带 multiSourceConfirmed 且旧值未标时补标；
   * publishedAt 缺失时以抓取时刻兜底（extra.timeIsFetchTime 标记），保证唯一键语义完整。
   *
   * 并发口径：两个方向工作流 09:00/21:00 同刻触发（新闻源为全市场源，两方向采到的新闻高度同题），
   * findOne 与 create 之间存在 REPEATABLE READ 快照读窗口——对方事务未提交时查不到、create 撞
   * uk_news_source_title_published（2026-11-10 实测爆发）。uk 冲突即「该新闻已存在」的确定性信号，
   * 与 findOne 命中分支同样跳过，属幂等语义的显式实现。
   */
  async upsertNews(items: NormalizedNews[]): Promise<{ saved: number; newTitles: string[] }> {
    let saved = 0
    const newTitles: string[] = []
    for (const n of items) {
      if (!n.title) continue
      const publishedAt = n.publishedAt ?? new Date()
      const confirmed = n.extra?.multiSourceConfirmed === true
      const existing = await MarketNews.findOne({ where: { source: n.source, title: n.title } as any })
      if (existing) {
        if (confirmed && !(existing as any).multiSourceConfirmed) {
          await MarketNews.update({ multiSourceConfirmed: true }, { where: { id: (existing as any).id } })
        }
        continue
      }
      try {
        await MarketNews.create({
          direction: n.direction,
          source: n.source,
          title: n.title,
          summary: n.summary,
          url: n.url,
          publishedAt,
          multiSourceConfirmed: confirmed,
          extra: n.publishedAt ? { ...n.extra } : { ...n.extra, timeIsFetchTime: true }
        } as any)
        saved += 1
        // 新建（真·增量事件）清单——盘中事件关联分析靠它判「本轮新发生的事」
        newTitles.push(n.title)
      } catch (e) {
        if ((e as any)?.name === 'SequelizeUniqueConstraintError') continue
        throw e
      }
    }
    return { saved, newTitles }
  }

  /** 研判落库（uk 幂等；重跑仅覆盖研判字段，回填字段永不覆写） */
  async saveOutlook(payload: OutlookSavePayload) {
    const existing = await MarketOutlook.findOne({
      where: { tradeDate: payload.tradeDate, direction: payload.direction, slot: payload.slot } as any
    })
    if (existing) {
      await MarketOutlook.update(
        {
          benchmarkSymbol: payload.benchmarkSymbol,
          runId: payload.runId ?? null,
          action: payload.action,
          amountSuggestion: payload.amountSuggestion,
          conviction: payload.conviction,
          watchedFocus: payload.watchedFocus as any,
          reasons: payload.reasons,
          newsRefs: payload.newsRefs as any,
          riskNotes: payload.riskNotes
        },
        { where: { id: (existing as any).id } }
      )
      return MarketOutlook.findByPk((existing as any).id)
    }
    return MarketOutlook.create(payload as any)
  }

  /** 命中基准行情（回填依据：当日 am 用当日快照；pm 用次日照到的当日快照）。
   * symbol 形态归一：DIRECTION_BENCHMARKS 存 secid 请求形态（1.000688 / 2.H30269），
   * 解析层落库是 API 响应的裸代码（000688 / H30269）——两种形态都命中
   * （2026-11-11 修复：形态不一致导致回填两天 0 命中，11-10 双 skipped 实锤） */
  async findBenchmarkQuote(tradeDate: string, direction: string, benchmarkSymbol: string) {
    const dotAt = benchmarkSymbol.indexOf('.')
    const bare = dotAt > 0 ? benchmarkSymbol.slice(dotAt + 1) : benchmarkSymbol
    return MarketQuoteDaily.findOne({
      where: { tradeDate, direction, symbol: { [Op.in]: dotAt > 0 ? [benchmarkSymbol, bare] : [benchmarkSymbol] } } as any
    })
  }

  /** 待回填研判：am 当日起（含历史补回）、pm 次日起（tradeDate < 今天），且 actual 尚未写入。
   * am 原为 tradeDate = today——当日轮未跑/基准缺失即永久 pending（11-10 tech/am 实锤发作），
   * 放宽为 <= 与 pm 同为历史全量兜底；幂等由 actualChangePct IS NULL 保证（已回填不进 due） */
  async findBackfillDue(today: string) {
    return MarketOutlook.findAll({
      where: {
        actualChangePct: { [Op.is]: null } as any,
        [Op.or]: [{ slot: 'am', tradeDate: { [Op.lte]: today } }, { slot: 'pm', tradeDate: { [Op.lt]: today } }]
      } as any
    })
  }

  /** 回填写入（仅 actual/hit 两列） */
  async setBackfill(id: number, actualChangePct: number, hit: boolean | null) {
    await MarketOutlook.update({ actualChangePct, hit }, { where: { id } })
  }

  /** 行情列表（按方向 + 日期段；DECIMAL 出口 Number 归一由 service 层做） */
  async listQuotes(direction: string, startDate: string, endDate: string) {
    return MarketQuoteDaily.findAll({
      where: { direction, tradeDate: { [Op.between]: [startDate, endDate] } } as any,
      order: [['tradeDate', 'DESC'], ['symbol', 'ASC']],
      raw: true
    })
  }

  /** 行情分页（方向/标的/源/日期段可选过滤；DECIMAL 出口归一在 service 层） */
  async paginateQuotes(
    options: { current: number; size: number },
    filters: { direction?: string; symbol?: string; source?: string; dateFrom?: string; dateTo?: string }
  ) {
    const where: any = {}
    if (filters.direction) where.direction = filters.direction
    if (filters.symbol) where.symbol = filters.symbol
    if (filters.source) where.source = filters.source
    if (filters.dateFrom || filters.dateTo) {
      where.tradeDate = {}
      if (filters.dateFrom) where.tradeDate[Op.gte] = filters.dateFrom
      if (filters.dateTo) where.tradeDate[Op.lte] = filters.dateTo
    }
    return MarketQuoteDaily.findAndCountAll({
      where,
      order: [['tradeDate', 'DESC'], ['symbol', 'ASC'], ['source', 'ASC']],
      limit: options.size,
      offset: (options.current - 1) * options.size
    })
  }

  /** 研判列表（分页） */
  async paginateOutlooks(options: { current: number; size: number }, direction?: string) {
    return MarketOutlook.findAndCountAll({
      where: direction ? { direction } : ({} as any),
      order: [['tradeDate', 'DESC'], ['slot', 'DESC']],
      limit: options.size,
      offset: (options.current - 1) * options.size
    })
  }

  // ---------- 事件影响（2026-11-10 盘中事件关联分析需求） ----------

  /** 事件影响批量落库（marketEventAnalysis 节点每轮写入） */
  async saveEventImpacts(
    rows: Array<{
      tradeDate: string
      analyzedAt: Date
      impact: string
      direction: string
      targets: unknown
      events: unknown
      targetsSnapshot: unknown
      analysis: string | null
      sourceRunId: number | null
    }>
  ): Promise<number> {
    if (!rows.length) return 0
    await MarketEventImpact.bulkCreate(rows as any)
    return rows.length
  }

  /** 事件影响分页（时间轴数据：analyzedAt 倒序；impact/direction/tradeDate 可选过滤） */
  async paginateEventImpacts(
    options: { current: number; size: number },
    filters: { tradeDate?: string; impact?: string; direction?: string; start?: string; end?: string }
  ) {
    const where: any = {}
    if (filters.tradeDate) where.tradeDate = filters.tradeDate
    if (filters.impact) where.impact = filters.impact
    if (filters.direction) where.direction = filters.direction
    // 范围口径（2026-11-10 多粒度需求）：analyzedAt 落库为北京墙钟字符串，直接字符串比较安全
    if (filters.start) where.analyzedAt = { ...where.analyzedAt, [Op.gte]: `${filters.start} 00:00:00` } as any
    if (filters.end) where.analyzedAt = { ...where.analyzedAt, [Op.lte]: `${filters.end} 23:59:59` } as any
    return MarketEventImpact.findAndCountAll({
      where,
      order: [['analyzedAt', 'DESC'], ['id', 'DESC']],
      limit: options.size,
      offset: (options.current - 1) * options.size
    })
  }

  /**
   * 事件影响周期聚合（2026-11-10 多粒度需求，需求文档 §4.1）
   *
   * 按 granularity 把 analyzedAt 分桶（day/week/month/quarter/year），每桶输出：
   * 判定组数、级别分布（high/medium/low）、方向分布（利好/利空/中性）、桶起止时间。
   * before（ISO 字符串）= 游标：只统计该时刻之前的桶（加载更早用），按桶末时间倒序。
   * 全程 DATE_FORMAT/SQL 函数出字符串，规避 mysql2 DATE 对象 8 小时假象（当日实测坑）。
   */
  async summarizeEventImpacts(
    granularity: 'day' | 'week' | 'month' | 'quarter' | 'year',
    opts: { before?: string; limit?: number }
  ) {
    const bucketExpr =
      granularity === 'week'
        ? // ISO 周口径（需求 §4.1）：YEARWEEK(,3) 单值桶键，跨年 W52/W53 不与次年年初混桶
          "CONCAT(YEARWEEK(analyzedAt, 3), '')"
        : granularity === 'month'
          ? "DATE_FORMAT(analyzedAt, '%Y-%m')"
          : granularity === 'quarter'
            ? "CONCAT(YEAR(analyzedAt), '-Q', QUARTER(analyzedAt))"
            : granularity === 'year'
              ? 'YEAR(analyzedAt)'
              : "DATE_FORMAT(analyzedAt, '%Y-%m-%d')"
    // MIN/MAX 也必须 DATE_FORMAT 出字符串：裸 DATE 会被 mysql2 对象化为 UTC ISO，
    // 前端 slice(0,10) 取日期会回退一天（2026-11-10 实测坑）
    const startAtExpr = granularity === 'day' ? "DATE_FORMAT(MIN(analyzedAt), '%Y-%m-%d %H:%i:%s')" : "DATE_FORMAT(MIN(analyzedAt), '%Y-%m-%d')"
    const endAtExpr = granularity === 'day' ? "DATE_FORMAT(MAX(analyzedAt), '%Y-%m-%d %H:%i:%s')" : "DATE_FORMAT(MAX(analyzedAt), '%Y-%m-%d')"
    const where = opts.before ? { analyzedAt: { [Op.lt]: opts.before } } : {}
    return MarketEventImpact.findAll({
      attributes: [
        [Sequelize.literal(bucketExpr), 'bucket'],
        [Sequelize.literal(startAtExpr), 'startAt'],
        [Sequelize.literal(endAtExpr), 'endAt'],
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'total'],
        [Sequelize.fn('SUM', Sequelize.literal("impact = 'high'")), 'high'],
        [Sequelize.fn('SUM', Sequelize.literal("impact = 'medium'")), 'medium'],
        [Sequelize.fn('SUM', Sequelize.literal("impact = 'low'")), 'low'],
        [Sequelize.fn('SUM', Sequelize.literal("direction = '利好'")), 'bullish'],
        [Sequelize.fn('SUM', Sequelize.literal("direction = '利空'")), 'bearish'],
        [Sequelize.fn('SUM', Sequelize.literal("direction = '中性'")), 'neutral']
      ],
      where,
      // Literal 不在 group 类型 union（string | Fn | Col）内，断言仅过编译——运行时仍输出原 SQL 片段
      group: [Sequelize.literal(bucketExpr) as any],
      order: [[Sequelize.literal('MAX(analyzedAt)'), 'DESC']],
      limit: Math.max(1, Math.min(opts.limit ?? 26, 100)),
      raw: true
    })
  }

  /** 新闻列表（分页，按方向） */
  async paginateNews(options: { current: number; size: number }, direction: string) {
    return MarketNews.findAndCountAll({
      where: { direction } as any,
      order: [['publishedAt', 'DESC']],
      limit: options.size,
      offset: (options.current - 1) * options.size
    })
  }

  /** 命中统计（行数小，JS 聚合；hitRate = hit 真数 / (真+假)，pending 不计入） */
  async hitStats(direction: string) {
    const rows = await MarketOutlook.findAll({ where: { direction } as any, raw: true })
    const total = rows.length
    const hitCount = rows.filter(r => (r as any).hit === true).length
    const missCount = rows.filter(r => (r as any).hit === false).length
    const pendingCount = rows.filter(r => (r as any).hit === null || (r as any).hit === undefined).length
    return {
      total,
      hitCount,
      missCount,
      pendingCount,
      hitRate: hitCount + missCount > 0 ? Math.round((hitCount / (hitCount + missCount)) * 10000) / 100 : null
    }
  }
}
