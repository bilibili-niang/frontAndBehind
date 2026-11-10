/**
 * 行情历史回填（2026-11-10 观察样本积累，用户需求：历史数据回填）
 *
 * 对全部收录标的（pan_market Top500 + tech/bond 精选池 + 基准指数）拉 eastmoney 日 K
 * （lmt=70 ≈ 3 个月交易日），parseEmKline 归一后幂等落库（updateOnDuplicate 覆盖已有行）。
 * 历史段为 eastmoney 单源（tencent/sina 历史接口未实现，当日起双源）；p-limit 3 并发，礼貌抓取。
 *
 * 连接生产库（.env.development 同 dev 后端）。运行（约 3~5 分钟）：
 * cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\backfill-kline.ts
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
  const { Sequelize } = appRequire('Z:\\frontAndBehind\\backend\\node_modules\\sequelize-typescript')
  const MarketQuoteDaily = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\schema\\market\\MarketQuoteDaily').default
  const eastmoney = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\service\\Workflow\\utils\\marketParsers\\eastmoney.ts')
  const pLimit = appRequire('p-limit').default ?? appRequire('p-limit')

  const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
    dialect: 'mysql',
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT),
    logging: false,
    timezone: '+08:00',
    models: [MarketQuoteDaily]
  })

  const KLINE_DAYS = 70

  const upsertQuotes = async (quotes: any[]): Promise<number> => {
    const rows = quotes.filter((q: any) => /^\d{4}-\d{2}-\d{2}$/.test(q.tradeDate))
    if (!rows.length) return 0
    await MarketQuoteDaily.bulkCreate(
      rows.map((q: any) => ({
        tradeDate: q.tradeDate,
        direction: q.direction,
        symbol: q.symbol,
        symbolName: q.symbolName ?? null,
        source: q.source ?? 'eastmoney',
        open: q.open ?? null,
        high: q.high ?? null,
        low: q.low ?? null,
        close: q.close ?? null,
        prevClose: q.prevClose ?? null,
        changePct: q.changePct ?? null,
        volume: q.volume ?? null,
        turnover: q.turnover ?? null,
        extra: q.extra ?? null
      })),
      { updateOnDuplicate: ['symbolName', 'open', 'high', 'low', 'close', 'prevClose', 'changePct', 'volume', 'turnover', 'extra'] }
    )
    return rows.length
  }

  // 收集全部标的 secid（pan_market 500 只 + 精选池 + 基准指数，去重）
  const etfList = JSON.parse(readFileSync('Z:\\frontAndBehind\\.temp\\market-etf-import\\etf-list.json', 'utf8'))
  const targets = new Map<string, { secid: string; direction: string; name: string }>()
  for (const x of etfList) {
    if (!targets.has(x.code)) targets.set(x.code, { secid: x.eastmoneySecid, direction: 'pan_market', name: x.name })
  }
  for (const [secid, code, name, direction] of [
    ['1.000688', '000688', '科创50指数', 'tech'],
    ['1.588000', '588000', '科创50ETF', 'tech'],
    ['1.513100', '513100', '纳指ETF', 'tech'],
    ['2.H30269', 'H30269', '红利低波指数', 'bond_dividend_lowvol'],
    ['1.512890', '512890', '红利低波ETF', 'bond_dividend_lowvol'],
    ['1.511260', '511260', '十年国债ETF', 'bond_dividend_lowvol']
  ] as const) {
    if (!targets.has(code)) targets.set(code, { secid, direction, name })
  }
  console.log('回填标的数:', targets.size, '（K 线深度', KLINE_DAYS, '根）')

  const limit = pLimit(3)
  let done = 0
  let fail = 0
  const tasks = [...targets.values()].map(t =>
    limit(async () => {
      try {
        const body = await eastmoney.fetchEmKline(t.secid, KLINE_DAYS)
        const quotes = eastmoney.parseEmKline(body, { direction: t.direction, source: 'eastmoney' })
        const n = await upsertQuotes(quotes.map((q: any) => ({ ...q, direction: t.direction, source: 'eastmoney' })))
        done += 1
        if (done % 50 === 0) console.log(`进度 ${done}/${targets.size}（本批标的落库 ${n} 行）`)
      } catch (e) {
        fail += 1
        console.log(`✗ ${t.code} ${t.name}: ${String((e as any)?.message ?? e).slice(0, 80)}`)
      }
    })
  )
  await Promise.all(tasks)

  console.log(`\n回填完成：成功 ${done}、失败 ${fail}`)
  const [dist] = (await seq.query(
    'SELECT direction, DATE(tradeDate) AS tradeDate, COUNT(*) AS n FROM market_quote_daily GROUP BY direction, DATE(tradeDate) ORDER BY tradeDate DESC LIMIT 5'
  )) as any[]
  console.log('落库分布（最新 5 组）:', JSON.stringify(dist, null, 1))
  await seq.close()
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
