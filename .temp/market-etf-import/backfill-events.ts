/**
 * 事件影响历史回填（2026-11-10 观察样本积累；2026-11-12 口径升级）
 *
 * 库内按日模式：从 market_news 读指定日期的新闻，配合当日行情概览
 * （market_quote_daily，行情已由 backfill-kline 回填）逐日 LLM 关联分析，落 market_event_impact
 * （analyzedAt=该日 20:30 模拟时点）。已有影响记录的日期幂等跳过。
 *
 * LLM 口径（2026-11-12 用户拍板「一个个识别，额度不省」升级）：
 * - 每日新闻按批（BATCH=40 条/次调用）分批识别，**相关事件逐条独立输出**——
 *   禁止把多条相关新闻聚类合并进同一 impact 项（聚类会漏判，正是要修的）
 * - 无关联常规资讯批内聚合一行 low（targets 空），避免无意义行淹没表（与盘中链口径一致）
 * - 调用次数不设限：18 天段约 200 次、全量 87 天段约 1300 次
 *
 * cls 历史游标回溯见 backfill-news-history.ts（2026-11-12 已解封验证）。
 *
 * 运行（约 1 分钟/天，参数=指定日期，缺省自动跑全部候选日）：
 * cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\backfill-events.ts [日期YYYY-MM-DD]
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
  const CronConfig = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\schema\\cron\\CronConfig').default
  const llmClient = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\service\\Llm\\llmClient.ts')

  const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
  const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
    dialect: 'mysql', host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), logging: false, timezone: '+08:00',
    // CronConfig 必须注册：llmClient → llmProviderConfigService → CronConfigRepository 动态解析 provider（2026-11-12 实测 Model not initialized）
    models: [MarketNews, MarketQuoteDaily, MarketEventImpact, CronConfig]
  })

  const explicitDay = process.argv[2]
  // 候选日：库内有新闻且（显式指定 或 尚无影响记录）的日期（北京时间口径：DATE(publishedAt)）
  // DATE_FORMAT 直接出字符串，绕开 mysql2 对 DATE/DATEONLY 的时区对象化假象（2026-11-10 实测坑）
  const [dayRows] = await conn.execute(
    "SELECT DATE_FORMAT(publishedAt, '%Y-%m-%d') AS day, COUNT(*) AS n FROM market_news GROUP BY day ORDER BY day DESC"
  )
  const [impactDays] = await conn.execute("SELECT DISTINCT DATE_FORMAT(tradeDate, '%Y-%m-%d') AS tradeDate FROM market_event_impact")
  const impactedDays = new Set((impactDays as any[]).map(r => String(r.tradeDate).slice(0, 10)))
  const days = (dayRows as any[])
    .map(r => ({ day: String(r.day).slice(0, 10), n: Number(r.n) }))
    .filter(r => (explicitDay ? r.day === explicitDay : !impactedDays.has(r.day)))
  console.log('候选回填日:', days.map(d => `${d.day}(${d.n}条)`).join(', ') || '（无——全部日期已有影响记录）')

  for (const { day } of days) {
    // ORDER BY 必须带 id 次级键（2026-11-12 实测）：publishedAt 同秒多条时顺序不稳定，
    // 批切分漂移会让批级幂等指纹失效 + 重跑产生重复判定
    const [newsRows] = await conn.execute(
      'SELECT source, title, publishedAt FROM market_news WHERE DATE(publishedAt) = ? ORDER BY publishedAt ASC, id ASC',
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
    if (!dayNews.length) {
      console.log(`[${day}] 无新闻，跳过`)
      continue
    }

    // 分批逐条识别（2026-11-12 口径）：BATCH 条/次调用，相关事件逐条独立输出、无关联批内聚合
    const BATCH = 40
    const batches: any[][] = []
    for (let i = 0; i < dayNews.length; i += BATCH) batches.push(dayNews.slice(i, i + BATCH))

    const system =
      '你是 A 股市场的事件影响分析员。输入是某交易日的新闻快讯（本批含序号）与当日全市场 ETF 行情概览。\n' +
      '任务：逐条判定每条新闻与关注的 ETF 标的/板块的关联：\n' +
      '1. 与标的/板块相关的新闻：每条单独输出一个 impact 项（events 只含该条标题），禁止把多条新闻合并进同一项；' +
      '多条新闻指向同一主题也各自独立输出（targets 可相同）。判定 targets（板块名或 6 位标的代码）、' +
      'direction、impact（high=显著改变走势的重量级事件；medium=板块级扰动）、analysis（一句话）。\n' +
      '2. direction 必须严格三选一：「利好」「利空」「中性」——跨方向事件（如利好黄金、利空权益）取影响主导方归入对应单一方向，禁止输出复合方向。\n' +
      '3. 与关注标的无关的常规资讯（外交/社会/无关个股公告等）：合并输出一个 impact 项，targets=[]，impact=low，' +
      'direction=中性，events 列出这些标题，analysis 写「与关注标的无关」。\n' +
      '只输出一个 JSON 对象：{"impacts":[{"targets":[...],"impact":"high|medium|low","direction":"利好|利空|中性","analysis":"...","events":["..."]}]}。' +
      '不要输出 JSON 以外的任何文字。'

    const userHead =
      `交易日：${day}（收盘后复盘口径）\n` +
      `当日全市场 ETF 概览：共 ${qs.length} 只，上涨 ${up} / 下跌 ${down}；涨幅前5：${top}；跌幅前5：${bottom}\n`

    const analyzedAt = new Date(`${day}T20:30:00.000+08:00`)
    let dayRows = 0
    let dayHigh = 0
    let dayFailed = 0

    for (let bi = 0; bi < batches.length; bi++) {
      const batch = batches[bi]
      // 批级幂等（2026-11-12 实测：超时残留进程并发跑出 46 组重复）——
      // 该批首条标题已落库 = 该批处理过（批切片不重叠，首条即批指纹），跳过
      const [existing] = await conn.execute(
        'SELECT COUNT(*) AS n FROM market_event_impact WHERE tradeDate = ? AND JSON_CONTAINS(events, JSON_QUOTE(?))',
        [day, String(batch[0].title)]
      )
      if (Number((existing as any[])[0].n) > 0) {
        console.log(`[${day}] 第 ${bi + 1}/${batches.length} 批已落库（幂等跳过）`)
        continue
      }
      const batchLines = batch.map((r, idx) => `${bi * BATCH + idx + 1}. [${r.source}] ${r.title}`).join('\n')
      let impacts: any[] = []
      // LLM 调用 + JSON 解析重试 1 次（2026-11-12 实测：LLM 偶发输出中文弯引号破坏 JSON；
      // 网络抖动 fetch 失败同吃。批级幂等保证重试安全）
      let lastErr: any = null
      for (let attempt = 0; attempt < 2 && !impacts.length; attempt++) {
        try {
          const result = await llmClient.chat({
            system,
            user: userHead + `本批新闻（${batch.length} 条）：\n${batchLines}\n按 system 规则逐条判定输出 JSON。`
          })
          // 截取首个 { 到末个 } 再解析：LLM 偶发在 JSON 外包裹说明文字
          const text = result.text.trim()
          const start = text.indexOf('{')
          const end = text.lastIndexOf('}')
          const parsed = JSON.parse(start >= 0 && end > start ? text.slice(start, end + 1) : text)
          impacts = Array.isArray(parsed.impacts) ? parsed.impacts : []
          if (!impacts.length) lastErr = new Error('空 impacts')
        } catch (e) {
          lastErr = e
          if (attempt === 0) await new Promise(r => setTimeout(r, 2000))
        }
      }
      if (!impacts.length) {
        dayFailed += 1
        console.log(`[${day}] 第 ${bi + 1}/${batches.length} 批失败(已重试): ${String((lastErr as any)?.message ?? lastErr).slice(0, 80)}`)
        continue
      }
      if (!impacts.length) {
        console.log(`[${day}] 第 ${bi + 1}/${batches.length} 批 LLM 返回空 impacts`)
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
      dayRows += rows.length
      dayHigh += rows.filter((r: any) => r.impact === 'high').length
    }

    console.log(`[${day}] 完成：${batches.length} 批 / 新闻 ${dayNews.length} 条 → 落库 ${dayRows} 组（high ${dayHigh}${dayFailed ? `，失败批 ${dayFailed}` : ''}）`)
  }

  await conn.end()
  await seq.close()
  console.log('\n事件影响历史回填完成')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
