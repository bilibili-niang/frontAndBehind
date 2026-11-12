/**
 * 市场研判 prompt 上下文工厂（.docs/11-12/市场情报研判深化需求.md T0-1/T0-2）
 *
 * 三件事：
 * 1. system 模板常量化（股票/黄金两版，prompt 升级必须 bump PROMPT_VERSION——T2-13 判定版本号根）
 * 2. getWatchedQuoteContext()：watched 标的近 5 交易日行情文本（治「LLM 盲判」——
 *    2026-11-12 实读 marketEventAnalysis 原 prompt 只有 watched 清单与新闻标题，无任何价位信息）
 * 3. 模板输出契约：impacts JSON（两版一致，节点侧解析无差别）
 */
import MarketQuoteDaily from '@/schema/market/MarketQuoteDaily'
import MarketService from '@/service/Market/MarketService'

/** 判定 prompt 版本（写入 market_event_impact.promptVersion，命中率分桶/对比按版本过滤） */
export const PROMPT_VERSION = 'v1'

/** 股票/基金体系事件分析 system（原 marketEventAnalysis 内联文本外置，语义等价） */
export const STOCK_EVENT_SYSTEM =
  '你是 A 股市场的事件影响分析员。输入是盘中最新发生的新闻快讯清单与当前关注标的清单。\n' +
  '任务：判断每条事件与哪些板块/关注标的相关、利好利空、影响级别。\n' +
  '影响级别口径：high=可能显著改变当日/次日走势的重量级事件（重大政策、宏观数据超预期大幅偏离、权重公司重大公告、地缘突发）；' +
  'medium=板块级扰动；low=常规资讯。\n' +
  '只输出一个 JSON 对象：{"impacts":[{"targets":["板块名或标的代码"],"impact":"high|medium|low","direction":"利好|利空|中性","analysis":"一句话分析","events":["涉及的事件标题"]}]}。\n' +
  '无关紧要的事件归入 low 并合并。不要输出 JSON 以外的任何文字。'

/** 黄金体系事件分析 system（品种族专属判定要素；M4 黄金新闻分析节点挂此版） */
export const GOLD_EVENT_SYSTEM =
  '你是贵金属（黄金）市场的事件影响分析员。输入是最新发生的新闻快讯清单与美元背景。\n' +
  '任务：判断每条事件对金价的方向（利好=推涨、利空=压制）、影响级别，analysis 需点明作用路径。\n' +
  '判定要素（按优先级）：实际利率预期（通胀/美联储表态/非农CPI）、美元指数方向（负相关）、避险情绪（地缘/金融风险，正向）、' +
  '央行购金与黄金 ETF 持仓线索、实物供需（金店/积存金需求）。\n' +
  '影响级别口径：high=FOMC/非农/CPI 超预期、地缘冲突升级、央行重大购金公告；medium=阶段性数据与ETF持仓变化；low=常规资讯。\n' +
  '只输出一个 JSON 对象：{"impacts":[{"targets":["品种代码如 AU9999"],"impact":"high|medium|low","direction":"利好|利空|中性","analysis":"一句话分析（点明作用路径）","events":["涉及的事件标题"]}]}。\n' +
  '不要输出 JSON 以外的任何文字。'

/** watched 标的近 N 交易日行情文本（LLM user 段注入；无数据返回空串） */
export async function getWatchedQuoteContext(days = 5): Promise<string> {
  const sub = await new MarketService().getSubscription()
  // watched 清单（direction key + code + name），与 marketEventAnalysis 原提取逻辑同构
  const watched = sub.directions.flatMap(d =>
    (d.symbols ?? [])
      .filter(s => s?.watched)
      .map(s => ({ direction: d.key, code: s.code, name: s.name ?? s.code }))
  )
  if (!watched.length) return ''

  const codes = [...new Set(watched.map(w => w.code))]
  // 近 N 交易日窗口（tradeDate 北京墙钟口径，直接字符串比较）
  const from = new Date(Date.now() + 8 * 3600 * 1000)
  from.setUTCDate(from.getUTCDate() - Math.ceil(days * 1.6)) // 日历日≈交易日×1.4 余量，双休不回填
  const fromDate = from.toISOString().slice(0, 10)

  const rows = await MarketQuoteDaily.findAll({
    where: { symbol: codes as any, tradeDate: { gte: fromDate } as any },
    order: [['tradeDate', 'DESC']],
    attributes: ['direction', 'symbol', 'tradeDate', 'close', 'changePct'],
    raw: true
  }) as any[]

  if (!rows.length) return ''

  // 按 direction+symbol 分组，每组截前 days 行
  const byKey = new Map<string, any[]>()
  for (const r of rows) {
    const key = `${r.direction}|${r.symbol}`
    const list = byKey.get(key) ?? []
    if (list.length < days) list.push(r)
    byKey.set(key, list)
  }

  const lines = watched
    .map(w => {
      const list = byKey.get(`${w.direction}|${w.code}`) ?? []
      if (!list.length) return null
      const seq = list
        .slice()
        .reverse() // 旧→新
        .map(r => `${r.tradeDate.slice(5)} ${r.close === null ? '--' : Number(r.close)}(${r.changePct === null ? '--' : Number(r.changePct).toFixed(2) + '%'})`)
        .join(' ')
      const latest = list[0]
      return `${w.code} ${w.name} 最新收盘 ${latest.close === null ? '--' : Number(latest.close)}（${latest.changePct === null ? '--' : Number(latest.changePct).toFixed(2) + '%'}）近${list.length}日: ${seq}`
    })
    .filter(Boolean)

  return lines.length ? `关注标的近期行情（供结合价位判断，非建议）：\n${lines.join('\n')}\n` : ''
}
