/**
 * 市场情报 Repository（市场情报自动化 Workflow，需求 §8 / 附录 C.5）
 *
 * 幂等口径（跟随仓内惯例：无 Model.upsert，改用唯一键 + bulkCreate updateOnDuplicate / find-then-write）：
 * - quotes：uk (tradeDate,direction,symbol,source)，ON DUPLICATE KEY UPDATE 重跑覆盖
 * - news：按 (source,title) 先查后写（绕开 publishedAt NULL 使唯一索引失效的坑），存在则只在跨源确认时补标
 * - outlook：uk (tradeDate,direction,slot)，更新仅覆盖研判字段，回填字段（actualChangePct/hit）永不覆写
 */
import { Op } from 'sequelize'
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

  /** 命中基准行情（回填依据：当日 am 用当日快照；pm 用次日照到的当日快照） */
  async findBenchmarkQuote(tradeDate: string, direction: string, benchmarkSymbol: string) {
    return MarketQuoteDaily.findOne({ where: { tradeDate, direction, symbol: benchmarkSymbol } as any })
  }

  /** 待回填研判：am 当日、pm 次日（tradeDate < 今天），且 actual 尚未写入 */
  async findBackfillDue(today: string) {
    return MarketOutlook.findAll({
      where: {
        actualChangePct: { [Op.is]: null } as any,
        [Op.or]: [{ slot: 'am', tradeDate: today }, { slot: 'pm', tradeDate: { [Op.lt]: today } }]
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
    filters: { tradeDate?: string; impact?: string; direction?: string }
  ) {
    const where: any = {}
    if (filters.tradeDate) where.tradeDate = filters.tradeDate
    if (filters.impact) where.impact = filters.impact
    if (filters.direction) where.direction = filters.direction
    return MarketEventImpact.findAndCountAll({
      where,
      order: [['analyzedAt', 'DESC'], ['id', 'DESC']],
      limit: options.size,
      offset: (options.current - 1) * options.size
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
