/**
 * 黄金行情服务（黄金行情监听 M1，.docs/11-12/黄金行情监听需求.md）
 *
 * 职责：源注册表逐源抓取入库（uk 幂等 upsert）/ 当日快照与历史查询 /
 * 阈值异动判定（与上一交易日快照比对，cron_config `gold_alert_threshold`）。
 * 仓储纪律：一律 Sequelize schema 查询，禁原生 SQL（§17.19）。
 * M3 邮件在 goldPull 工作流节点消费 checkThreshold 的告警结果（本服务只落库判定）。
 */
import { Op } from 'sequelize'
import { info, error } from '@/config/log4j'
import MarketGoldQuote from '@/schema/market/MarketGoldQuote'
import MarketGoldAlert from '@/schema/market/MarketGoldAlert'
import MarketNews from '@/schema/market/MarketNews'
import { GOLD_PROBERS } from '@/service/Workflow/utils/marketParsers/bankGold'
import { fetchUsdContext, todayBeijing } from '@/service/Workflow/utils/marketParsers/bankGold/sgx'
import CronConfigRepository from '@/repository/CronConfigRepository'
import { sendMail } from '@/service/Report/mailer'
import { renderGoldAlertMail, type GoldAlertMailItem } from '@/service/Market/mailTemplates'

export interface GoldPullResult {
  okCount: number
  failCount: number
  /** key → 错误消息（单源失败不中断整轮） */
  sourceStatus: Record<string, string>
  total: number
  /** 本轮是否发出了阈值异动邮件 */
  mailed: boolean
}

/** 阈值配置（cron_config gold_alert_threshold，元/克与百分比任一超即告警） */
interface GoldThreshold {
  amt: number
  pct: number
}

const DEFAULT_THRESHOLD: GoldThreshold = { amt: 2, pct: 0.8 }

export class GoldService {
  private configRepo = new CronConfigRepository()

  /** 逐源抓取 → upsert → 阈值判定（工作流节点与手动 pull 接口共用同一方法） */
  async pullAndSave(): Promise<GoldPullResult> {
    const sourceStatus: Record<string, string> = {}
    let okCount = 0
    let total = 0

    for (const prober of GOLD_PROBERS) {
      try {
        const { quotes } = await prober.fetch()
        // bulkCreate updateOnDuplicate：uk (sourceType, sourceId, tradeDate) 同日重抓覆盖
        await MarketGoldQuote.bulkCreate(quotes as any, {
          updateOnDuplicate: ['latestPrice', 'buyPrice', 'sellPrice', 'prevClose', 'changeAmt', 'changePct', 'pullTime', 'extra', 'updatedAt']
        })
        okCount += 1
        total += quotes.length
        await this.checkThreshold(quotes)
      } catch (e: unknown) {
        sourceStatus[prober.key] = e instanceof Error ? e.message : String(e)
      }
    }

    // 本轮新增告警即发邮件（阈值异动即时推送；无异动静默）。
    // 业务收敛在 service 层——工作流节点与手动 pull 接口双方复用（§8.1 惯例）。
    let mailed = false
    try {
      mailed = await this.sendPendingAlertMail()
    } catch (e: unknown) {
      // 邮件失败不反推抓取失败（抓取已入库），告警保持 notified=false 供下一轮重发
      error(`[GoldService] 告警邮件发送失败：${e instanceof Error ? e.message : String(e)}`)
    }

    const result: GoldPullResult = { okCount, failCount: Object.keys(sourceStatus).length, sourceStatus, total, mailed }

    // T0-3：美元背景入管道（抓取失败不阻塞主链路，当日键 KV 滚动）——日报与 M4 黄金 prompt 同源
    if (okCount > 0) {
      try {
        const usd = await fetchUsdContext()
        await this.configRepo.setJson(`gold_macro_context:${todayBeijing()}`, { usd, pulledAt: new Date() }, '黄金美元背景（当日滚动）')
      } catch (e: unknown) {
        sourceStatus['usd-context'] = e instanceof Error ? e.message : String(e)
        result.failCount = Object.keys(sourceStatus).length
      }
    }

    info(`[GoldService] pull 完成 ok=${okCount} fail=${result.failCount} total=${total} mailed=${mailed}`)
    return result
  }

  /** 当日（默认最新 tradeDate）全品种快照 */
  async listQuotes(params: { tradeDate?: string }) {
    const tradeDate = params.tradeDate || (await this.latestTradeDate())
    if (!tradeDate) return { records: [], tradeDate: null }
    const records = await MarketGoldQuote.findAll({
      where: { tradeDate },
      order: [['sourceType', 'ASC'], ['sourceId', 'ASC']]
    })
    return { records, tradeDate }
  }

  /** 单品种历史序列（tradeDate 升序，走势图消费） */
  async history(params: { sourceId: string; dateFrom?: string; dateTo?: string; current?: number; size?: number }) {
    const current = Math.max(1, Number(params.current) || 1)
    const size = Math.min(Math.max(1, Number(params.size) || 60), 500)
    const where: any = { sourceId: params.sourceId }
    if (params.dateFrom || params.dateTo) {
      where.tradeDate = {
        ...(params.dateFrom ? { [Op.gte]: params.dateFrom } : {}),
        ...(params.dateTo ? { [Op.lte]: params.dateTo } : {})
      }
    }
    const { rows, count } = await MarketGoldQuote.findAndCountAll({
      where,
      order: [['tradeDate', 'ASC']],
      offset: (current - 1) * size,
      limit: size
    })
    return { records: rows, total: count, current, size }
  }

  /** 全品种可用历史范围（前端走势图的品种下拉与日期范围提示） */
  async historySources() {
    const rows = await MarketGoldQuote.findAll({
      attributes: ['sourceType', 'sourceId', 'productName'],
      group: ['sourceType', 'sourceId', 'productName'],
      order: [['sourceId', 'ASC']]
    })
    return { records: rows }
  }

  /** 阈值事件分页 */
  async listAlerts(params: { current?: number; size?: number }) {
    const current = Math.max(1, Number(params.current) || 1)
    const size = Math.min(Math.max(1, Number(params.size) || 20), 100)
    const { rows, count } = await MarketGoldAlert.findAndCountAll({
      order: [['createdAt', 'DESC']],
      offset: (current - 1) * size,
      limit: size
    })
    return { records: rows, total: count, current, size }
  }

  /** 黄金新闻关键词（cron_config gold_news_keywords，单一数据源） */
  async goldNewsKeywords(): Promise<string[]> {
    return this.configRepo.getJson<string[]>('gold_news_keywords', [
      '黄金', '金价', '贵金属', '积存金', '金条', 'AU9999', '伦敦金', 'COMEX', '美联储'
    ])
  }

  /**
   * 黄金新闻流（M4）：market_news 全源数据按关键词过滤（title/summary 任一命中），
   * publishedAt 倒序分页——不建新表不双写，接口层过滤（需求文档 §3.1）。
   * 供前端消息段与 goldDailyMail 日报节点共用。
   */
  async goldNews(params: { current?: number; size?: number; tradeDate?: string }) {
    const current = Math.max(1, Number(params.current) || 1)
    const size = Math.min(Math.max(1, Number(params.size) || 20), 100)
    const keywords = await this.goldNewsKeywords()
    const likeClauses = keywords.map(k => ({ title: { [Op.like]: `%${k}%` } }))
    const summaryClauses = keywords.map(k => ({ summary: { [Op.like]: `%${k}%` } }))
    const where: any = { [Op.or]: [...likeClauses, ...summaryClauses] }
    if (params.tradeDate) where.publishedAt = { [Op.gte]: `${params.tradeDate} 00:00:00` }
    const { rows, count } = await MarketNews.findAndCountAll({
      where,
      order: [['publishedAt', 'DESC']],
      offset: (current - 1) * size,
      limit: size
    })
    return { records: rows, total: count, current, size, keywords }
  }

  /** 阈值判定：与该品种上一交易日快照比，超 cron_config 阈值落 MarketGoldAlert（同日同源去重） */
  private async checkThreshold(quotes: Array<{ sourceId: string; latestPrice: number | null; prevClose: number | null; productName: string | null; tradeDate: string }>) {
    const threshold = await this.configRepo.getJson<GoldThreshold>('gold_alert_threshold', DEFAULT_THRESHOLD)
    for (const q of quotes) {
      const prev = await this.prevSnapshot(q.sourceId, q.tradeDate)
      // 基准优先取库内上一快照，无历史时用源自带 prevClose（首日接入场景）
      const base = prev?.latestPrice ?? q.prevClose
      const curr = q.latestPrice
      if (!base || !curr) continue
      const changeAmt = Number((curr - base).toFixed(2))
      const changePct = Number(((changeAmt / base) * 100).toFixed(4))
      const hit = Math.abs(changeAmt) >= threshold.amt || Math.abs(changePct) >= threshold.pct
      if (!hit) continue

      // 同 sourceId + tradeDate 已有告警则跳过（盘中多轮抓取防重复推送）
      const dup = await MarketGoldAlert.findOne({ where: { sourceId: q.sourceId, tradeDate: q.tradeDate } })
      if (dup) continue

      await MarketGoldAlert.create({
        sourceType: 'sgx',
        sourceId: q.sourceId,
        productName: q.productName,
        tradeDate: q.tradeDate,
        prevPrice: base,
        currPrice: curr,
        changeAmt,
        changePct,
        direction: changeAmt > 0 ? 'up' : 'down',
        thresholdAmt: threshold.amt,
        thresholdPct: threshold.pct,
        notified: false
      } as any)
      info(`[GoldService] 阈值告警 ${q.sourceId} ${base}→${curr}（${changePct}%）`)
    }
  }

  /**
   * 发送未通知的阈值告警邮件（notified=false → 发送 → 回写 notified/notifiedAt）。
   * 无未通知告警静默不发；发送失败抛错由调用方记日志（告警保持未通知供下轮重发）。
   */
  private async sendPendingAlertMail(): Promise<boolean> {
    const pending = await MarketGoldAlert.findAll({ where: { notified: false }, order: [['id', 'ASC']] })
    if (!pending.length) return false

    const now = new Date(Date.now() + 8 * 3600 * 1000)
    const hhmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`
    const items: GoldAlertMailItem[] = pending.map(a => ({
      sourceId: a.sourceId,
      productName: a.productName,
      // DECIMAL 列 mysql2 返回字符串——邮件出口统一 Number() 归一（market_quote_daily 同坑先例）
      prevPrice: a.prevPrice === null ? null : Number(a.prevPrice),
      currPrice: a.currPrice === null ? null : Number(a.currPrice),
      changeAmt: a.changeAmt === null ? null : Number(a.changeAmt),
      changePct: a.changePct === null ? null : Number(a.changePct),
      direction: a.direction
    }))
    const tradeDate = pending[0].tradeDate
    const { html, subject } = renderGoldAlertMail({ tradeDate, time: hhmm, items })
    await sendMail({ subject, html })

    // 回写已通知（批量：按本轮 id 集合）
    const ids = pending.map(a => a.id)
    await MarketGoldAlert.update(
      { notified: true, notifiedAt: new Date() },
      { where: { id: { [Op.in]: ids } } }
    )
    info(`[GoldService] 阈值异动邮件已发：${items.length} 条（${ids.join(',')}）`)
    return true
  }

  /** 上一交易日快照（tradeDate 严格小于当前的最近一行） */
  private async prevSnapshot(sourceId: string, tradeDate: string) {
    return MarketGoldQuote.findOne({
      where: { sourceId, tradeDate: { [Op.lt]: tradeDate } },
      order: [['tradeDate', 'DESC']]
    })
  }

  private async latestTradeDate(): Promise<string | null> {
    const row = await MarketGoldQuote.findOne({ order: [['tradeDate', 'DESC']], attributes: ['tradeDate'] })
    return row?.tradeDate ?? null
  }
}

export default GoldService
