/**
 * 事件影响历史回填（2026-11-10 观察样本积累）
 *
 * 库内按日模式：从 market_news 读指定日期的新闻（研判轮/盘中轮已采），配合当日行情概览
 * （market_quote_daily，行情已由 backfill-kline 回填）逐日 LLM 关联分析，落 market_event_impact
 * （analyzedAt=该日 20:30 模拟时点）。已有影响记录的日期幂等跳过。
 *
 * cls 历史游标回溯（fetchClsNews lastTime）因当日触发软限流暂缓——解封后可用 --cls 模式补更早历史（待实施）。
 *
 * 运行（约 1~2 分钟，每日一次 LLM 调用）：
 * cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\backfill-events.ts [日期YYYY-MM-DD，缺省自动找库内有新闻且无影响记录的日期]
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const appDir = 'Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend'
const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter(l => /^[A-Za-z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)
const appRequire = createRequire(path.join(appDir, 'package.json'))

async function main() {
  const mysql = appRequire('mysql2/promise')
  const { Sequelize } = appRequire('Z:\\frontAndBehind\\backend\\node_modules\\sequelize-typescript')
  const MarketNews = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\schema\\market\\MarketNews').default
  const MarketQuoteDaily = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\schema\\market\\MarketQuoteDaily').default
  const MarketEventImpact = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\schema\\market\\MarketEventImpact').default
  const llmClient = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\service\\Llm\\llmClient.ts')

  const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
  const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
    dialect: 'mysql', host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), logging: false, timezone: '+08:00',
    models: [MarketNews, MarketQuoteDaily, MarketEventImpact]
  })

  const explicitDay = process.argv[2]
  // 候选日：库内有新闻且（显式指定 或 尚无影响记录）的日期（北京时间口径：DATE(DATE_ADD(publishedAt, INTERVAL 8 HOUR))）
  // DATE_FORMAT 直接出字符串，绕开 mysql2 对 DATE/DATEONLY 的时区对象化假象（2026-11-10 实测坑）
  const [dayRows] = await conn.execute(
    "SELECT DATE_FORMAT(DATE_ADD(publishedAt, INTERVAL 8 HOUR), '%Y-%m-%d') AS day, COUNT(*) AS n FROM market_news GROUP BY day ORDER BY day DESC"
  )
  const [impactDays] = await conn.execute("SELECT DISTINCT DATE_FORMAT(tradeDate, '%Y-%m-%d') AS tradeDate FROM market_event_impact")
  const impactedDays = new Set((impactDays as any[]).map(r => String(r.tradeDate).slice(0, 10)))
  const days = (dayRows as any[])
    .map(r => ({ day: String(r.day).slice(0, 10), n: Number(r.n) }))
    .filter(r => (explicitDay ? r.day === explicitDay : !impactedDays.has(r.day)))
  console.log('候选回填日:', days.map(d => `${d.day}(${d.n}条)`).join(', ') || '（无——全部日期已有影响记录）')

  for (const { day, n: newsCount } of days) {
    const [newsRows] = await conn.execute(
      'SELECT source, title, publishedAt FROM market_news WHERE DATE(DATE_ADD(publishedAt, INTERVAL 8 HOUR)) = ? ORDER BY publishedAt ASC',
      [day]
    )
    const [quoteRows] = await conn.execute(
      "SELECT symbol, symbolName, changePct FROM market_quote_daily WHERE DATE_FORMAT(tradeDate, '%Y-%m-%d') = ? AND source = 'eastmoney' ORDER BY changePct DESC",
      [day]
    )
    const qs = quoteRows as any[]
    if (!qs.length) {
      console.log(`[${day}] 无当日行情快照（行情未回填到该日），跳过`)
      continue
    }
    const up = qs.filter(q => Number(q.changePct) > 0).length
    const down = qs.filter(q => Number(q.changePct) < 0).length
    const top = qs.slice(0, 5).map((q: any) => `${q.symbol} ${q.symbolName} ${Number(q.changePct) > 0 ? '+' : ''}${Number(q.changePct).toFixed(2)}%`).join('；')
    const bottom = qs.slice(-5).map((q: any) => `${q.symbol} ${q.symbolName} ${Number(q.changePct) > 0 ? '+' : ''}${Number(q.changePct).toFixed(2)}%`).join('；')
    const dayNews = newsRows as any[]
    const newsLines = dayNews.map(r => `- [${r.source}] ${r.title}`).join('\n')

    const options = {
      system:
        '你是 A 股市场的事件影响分析员。输入是某交易日发生的新闻快讯清单与当日全市场 ETF 行情概览。\n' +
        '任务：把事件按主题聚类，判断每类事件与哪些板块/标的相关、利好利空、影响级别（high=显著改变走势的重量级事件；medium=板块级扰动；low=常规资讯）。\n' +
        '只输出一个 JSON 对象：{"impacts":[{"targets":["板块名或标的代码"],"impact":"high|medium|low","direction":"利好|利空|中性","analysis":"一句话分析","events":["事件标题"]}]}。\n' +
        '不要输出 JSON 以外的任何文字。',
      user:
        `交易日：${day}（收盘后复盘口径）\n` +
        `当日全市场 ETF 概览：共 ${qs.length} 只，上涨 ${up} / 下跌 ${down}；涨幅前5：${top}；跌幅前5：${bottom}\n` +
        `当日新闻（${dayNews.length} 条）：\n${newsLines}\n` +
        '按 system 规则输出关联分析 JSON。'
    }

    let impacts: any[] = []
    try {
      const result = await llmClient.chat(options)
      const parsed = JSON.parse(result.text)
      impacts = Array.isArray(parsed.impacts) ? parsed.impacts : []
    } catch (e) {
      console.log(`[${day}] 分析失败: ${String((e as any)?.message ?? e).slice(0, 100)}（跳过该日）`)
      continue
    }
    if (!impacts.length) {
      console.log(`[${day}] LLM 返回空 impacts，跳过`)
      continue
    }

    const snapshotMap = new Map<string, { symbol: string; name: string; changePct: number | null }>()
    for (const i of impacts) {
      for (const t of i.targets ?? []) {
        for (const c of String(t).match(/\d{6}/g) ?? []) {
          const row = qs.find((q: any) => q.symbol === c)
          if (row && !snapshotMap.has(c)) snapshotMap.set(c, { symbol: c, name: String(row.symbolName ?? c), changePct: Number(row.changePct) })
        }
      }
    }
    const analyzedAt = new Date(`${day}T20:30:00.000+08:00`)
    const rows = impacts.map(i => ({
      tradeDate: day,
      analyzedAt,
      impact: String(i.impact ?? 'low'),
      direction: String(i.direction ?? '中性'),
      targets: i.targets ?? [],
      events: i.events ?? [],
      targetsSnapshot: [...snapshotMap.values()],
      analysis: i.analysis ?? null,
      sourceRunId: null
    }))
    await MarketEventImpact.bulkCreate(rows as any)
    console.log(`[${day}] 落库 ${rows.length} 组影响判定（新闻 ${newsCount} 条；high: ${rows.filter(r => r.impact === 'high').length}）`)
  }

  await conn.end()
  await seq.close()
  console.log('\n事件影响历史回填完成')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
