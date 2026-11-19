/**
 * MarketService / MarketRepository 单测（附录 C.5 门禁）
 *
 * ① 纯函数组（零外呼）：clampAmount 档位收敛 / computeHit 方向命中 / validateWatchedFocus 硬校验
 * ② DB 集成组（连开发库，连不上自动 skip）：行情幂等覆盖、新闻同源去重+跨源补标、
 *    研判重跑不覆写回填字段、backfillOutcomes（am 当日 / pm 历史日期）、hitStats 聚合。
 * 测试数据全部带可追踪标记（__TEST_SYM__ / __TEST__ 前缀 / createdAt ≥ 测试启动时刻），after 统一清理。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/market/marketService.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'

import seq from '@/config/db'
import MarketQuoteDaily from '@/schema/market/MarketQuoteDaily'
import MarketNews from '@/schema/market/MarketNews'
import MarketOutlook from '@/schema/market/MarketOutlook'
import MarketService, {
  AMOUNT_LADDER,
  DEFAULT_SUBSCRIPTION,
  beijingToday,
  clampAmount,
  computeHit,
  normalizePrimarySource,
  validateWatchedFocus
} from '@/service/Market/MarketService'
import type { NormalizedNews, NormalizedQuote } from '@/service/Workflow/utils/marketParsers/normalize'

// ---------- ① 纯函数 ----------

test('clampAmount：非正/非法 → null（无建议）', () => {
  assert.equal(clampAmount(null), null)
  assert.equal(clampAmount(undefined), null)
  assert.equal(clampAmount(0), null)
  assert.equal(clampAmount(-800), null)
  assert.equal(clampAmount('abc'), null)
})

test('clampAmount：吸附最近档位、超限收敛 3000', () => {
  assert.equal(clampAmount(200), 500)
  assert.equal(clampAmount(700), 500) // 700 距 500 差 200、距 1000 差 300 → 500
  assert.equal(clampAmount(850), 1000)
  assert.equal(clampAmount(1200), 1000)
  assert.equal(clampAmount(2500), 2000)
  assert.equal(clampAmount(2800), 3000)
  assert.equal(clampAmount(9999), 3000)
  assert.deepEqual([...AMOUNT_LADDER], [500, 1000, 2000, 3000])
})

test('computeHit：buy 看涨 / reduce 看跌 / hold 不判胜负', () => {
  assert.equal(computeHit('buy', 0.5), true)
  assert.equal(computeHit('buy', -0.5), false)
  assert.equal(computeHit('reduce', -0.5), true)
  assert.equal(computeHit('reduce', 0.5), false)
  assert.equal(computeHit('hold', 0.5), null)
  assert.equal(computeHit('buy', null), null)
  assert.equal(computeHit('buy', NaN), null)
})

test('validateWatchedFocus：清单内放行 / 清单外硬拒 / 非数组硬拒', () => {
  validateWatchedFocus(null, ['588000']) // 无关注不校验
  validateWatchedFocus([{ symbol: '588000', conclusion: '观望' }], ['588000', '110022'])
  assert.throws(() => validateWatchedFocus([{ symbol: '600519' }], ['588000']), /清单外/)
  assert.throws(() => validateWatchedFocus('not-array', ['588000']), /必须为数组/)
})

test('beijingToday：YYYY-MM-DD 形态 + 默认订阅骨架含双方向与示例标的池', () => {
  assert.match(beijingToday(), /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(DEFAULT_SUBSCRIPTION.directions.length, 2)
  assert.equal(DEFAULT_SUBSCRIPTION.directions[0].benchmark, '1.000688')
  assert.equal(DEFAULT_SUBSCRIPTION.directions[1].benchmark, '2.H30269')
  // §7 定稿：symbols 对象数组（含 type/watched），watched=true 派生 watchedFocus 白名单
  assert.ok(Array.isArray(DEFAULT_SUBSCRIPTION.directions[0].symbols))
  assert.equal(DEFAULT_SUBSCRIPTION.directions[0].symbols[0].code, '588000')
  assert.equal(DEFAULT_SUBSCRIPTION.directions[0].symbols[0].watched, true)
  assert.equal(DEFAULT_SUBSCRIPTION.directions[1].symbols.some(s => s.type === 'rate'), true)
})

test('normalizePrimarySource：清单内保持 / 清单外回退首启用源 / 全空保持原值（2026-11-19 审查 P3）', () => {
  // 主源在启用清单内 → 原样保持
  assert.equal(normalizePrimarySource({ primarySource: 'tencent', sources: ['eastmoney', 'tencent'] }), 'tencent')
  // 主源不在清单（被关掉后保存）→ 回退首个启用源
  assert.equal(normalizePrimarySource({ primarySource: 'tencent', sources: ['eastmoney', 'sina'] }), 'eastmoney')
  // 主源缺省 → 'eastmoney'
  assert.equal(normalizePrimarySource({}), 'eastmoney')
  // sources 全空（源全关保存）→ 无可回退，保持原值（展示层兜底与前端口径一致）
  assert.equal(normalizePrimarySource({ primarySource: 'tencent', sources: [] }), 'tencent')
  assert.equal(normalizePrimarySource({ primarySource: 'tencent' }), 'tencent')
  // sources 含脏元素 → 过滤后不影响回退
  assert.equal(normalizePrimarySource({ primarySource: 'xxx', sources: ['', 'sina'] }), 'sina')
})

// ---------- ② DB 集成（连不上开发库自动 skip） ----------

const service = new MarketService()
const TEST_SYMBOL = '__TEST_SYM__'
const TEST_NEWS_TITLE = '__TEST__ 跨源标题一致性验证'
const OUTLOOK_DATE = '2000-01-01'
const testStartedAt = new Date()
let dbUp = false

const mkQuote = (over: Partial<NormalizedQuote> = {}): NormalizedQuote => ({
  direction: 'tech',
  symbol: TEST_SYMBOL,
  symbolName: '测试标的',
  source: 'eastmoney',
  tradeDate: beijingToday(),
  open: 1.3,
  high: 1.35,
  low: 1.29,
  close: 1.327,
  prevClose: 1.326,
  changePct: 0.08,
  volume: 5331502900,
  turnover: 7127767172,
  extra: {},
  ...over
})

const mkNews = (over: Partial<NormalizedNews> = {}): NormalizedNews => ({
  direction: 'tech',
  source: 'cls',
  title: TEST_NEWS_TITLE,
  summary: '测试摘要',
  url: null,
  publishedAt: new Date('2026-11-09T08:00:00+08:00'),
  extra: {},
  ...over
})

before(async () => {
  try {
    await Promise.race([
      seq.authenticate(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('db timeout')), 4000))
    ])
    await seq.sync() // 仅创建缺失表（market_* 三表首跑在此建表，不动既有表）
    dbUp = true
  } catch {
    dbUp = false
  }
})

after(async () => {
  if (!dbUp) return
  await MarketQuoteDaily.destroy({ where: { symbol: { [Op.like]: '__TEST_SYM__%' } } as any })
  await MarketNews.destroy({ where: { title: { [Op.like]: '__TEST__%' } } as any })
  // 研判行按创建时间清理（只删本测试轮创建的，不碰真实历史）；
  // 并发文件隔离：本文件研判全用 tech，限定方向避免误删并行文件（marketSaveNode 用 bond 方向）的行
  await MarketOutlook.destroy({ where: { createdAt: { [Op.gte]: testStartedAt }, direction: 'tech' } as any })
  // 基准快照按 symbol 清，不再限定 tradeDate=OUTLOOK_DATE：本测试还写了今日行，
  // 只删 OUTLOOK_DATE 会让今日假数据（close=1000/prevClose=990）漏进生产，
  // 与真实 000688 行并存导致 findBenchmarkQuote 两形态命中、回填值随机跳（2026-11-13 实测）。
  // 生产解析层落库恒为裸代码，secid 形态 '1.000688' 只可能来自本测试（全库实测仅此 2 行）。
  await MarketQuoteDaily.destroy({ where: { symbol: '1.000688' } as any })
  try {
    await seq.close()
  } catch {
    // ignore
  }
})

const dbTest = (name: string, fn: (t: any) => Promise<void>) => {
  test(name, async t => {
    if (!dbUp) return t.skip('开发库不可达，DB 集成组跳过')
    await fn(t)
  })
}

dbTest('行情幂等：同键重跑不增行、重跑覆盖数值', async () => {
  await service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [mkQuote()] })
  await service.saveRunResults({
    direction: 'tech',
    slot: 'am',
    quotes: [mkQuote({ close: 9.99, changePct: 12.34 })]
  })
  const rows = await MarketQuoteDaily.findAll({
    where: { symbol: TEST_SYMBOL, source: 'eastmoney', tradeDate: beijingToday() } as any,
    raw: true
  })
  assert.equal(rows.length, 1)
  assert.equal(Number((rows[0] as any).close), 9.99) // ON DUPLICATE KEY UPDATE 覆盖
})

dbTest('行情入库：tradeDate 缺失的行被拒（无日期无法归位）', async () => {
  await service.saveRunResults({
    direction: 'tech',
    slot: 'am',
    quotes: [mkQuote({ tradeDate: '', symbol: `${TEST_SYMBOL}_2` })]
  })
  const rows = await MarketQuoteDaily.findAll({ where: { symbol: `${TEST_SYMBOL}_2` } as any })
  assert.equal(rows.length, 0)
})

dbTest('新闻：同源同题去重（重跑不增行）；跨源保留两条并双方补标', async () => {
  await service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [], news: [mkNews()] })
  await service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [], news: [mkNews()] }) // 重跑
  const rows = await MarketNews.findAll({ where: { title: TEST_NEWS_TITLE } as any, raw: true })
  assert.equal(rows.length, 1)
  assert.equal(Number(rows[0].multiSourceConfirmed), 0)

  await service.saveRunResults({
    direction: 'tech',
    slot: 'am',
    quotes: [],
    news: [mkNews({ source: 'wallstreetcn', extra: { multiSourceConfirmed: true } })]
  })
  await service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [], news: [mkNews({ extra: { multiSourceConfirmed: true } })] })
  const all = await MarketNews.findAll({ where: { title: TEST_NEWS_TITLE } as any, raw: true })
  assert.equal(all.length, 2) // 跨源保留两条
  assert.ok(all.every(r => Number(r.multiSourceConfirmed) === 1)) // 双方补标
})

dbTest('研判：重跑仅覆盖研判字段，回填字段（actual/hit）永不覆写', async () => {
  const o = { action: 'hold' as const, conviction: 'medium' as const, amountSuggestion: 800, reasons: 'r1' }
  const s1 = await service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [], outlook: { ...o } })
  const id = (s1.outlook as any).id
  await MarketOutlook.update({ actualChangePct: 0.42, hit: true }, { where: { id } })
  await service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [], outlook: { ...o, reasons: 'r2' } })
  const row: any = await MarketOutlook.findByPk(id, { raw: true })
  assert.equal(row.reasons, 'r2') // 研判字段已覆盖
  assert.equal(Number(row.actualChangePct), 0.42) // 回填字段保留
  assert.equal(Number(row.hit), 1)
  assert.equal(Number(row.amountSuggestion), 1000) // clampAmount(800)=1000（吸附最近档位）
})

dbTest('研判：金额档位收敛落库（1200 → 1000）', async () => {
  const s = await service.saveRunResults({
    direction: 'tech',
    slot: 'am',
    quotes: [],
    outlook: { action: 'buy', conviction: 'high', amountSuggestion: 1200 }
  })
  assert.equal(Number((s.outlook as any).amountSuggestion), 1000)
})

dbTest('研判：watchedFocus 清单外标的 → BusinessError 硬拒', async () => {
  await assert.rejects(
    () =>
      service.saveRunResults({
        direction: 'tech',
        slot: 'am',
        quotes: [],
        outlook: { action: 'hold', conviction: 'low', watchedFocus: [{ symbol: '__NOT_WATCHED__' }] }
      }),
    /清单外/
  )
})

dbTest('研判：非法 action / conviction → BusinessError；未知方向 → BusinessError', async () => {
  await assert.rejects(
    () => service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [], outlook: { action: 'allin', conviction: 'high' } as any }),
    /action/
  )
  await assert.rejects(
    () => service.saveRunResults({ direction: 'tech', slot: 'am', quotes: [], outlook: { action: 'hold', conviction: 'sure' } as any }),
    /conviction/
  )
  await assert.rejects(() => service.saveRunResults({ direction: 'gold', slot: 'am', quotes: [] }), /未知方向/)
})

dbTest('backfillOutcomes：am 当日 + pm 历史日期均可回填；reduce 看跌遇涨为 miss', async () => {
  // 今日 + 历史（2000-01-01）两份基准快照
  await MarketQuoteDaily.bulkCreate(
    [
      {
        tradeDate: beijingToday(),
        direction: 'tech',
        symbol: '1.000688',
        symbolName: '科创50指数',
        source: 'eastmoney',
        close: 1000,
        prevClose: 990,
        changePct: 1.01,
        extra: {}
      },
      {
        tradeDate: OUTLOOK_DATE,
        direction: 'tech',
        symbol: '1.000688',
        symbolName: '科创50指数',
        source: 'eastmoney',
        close: 1000,
        prevClose: 990,
        changePct: 1.01,
        extra: {}
      }
    ] as any,
    { updateOnDuplicate: ['changePct'] }
  )
  // uk 幂等可能复用早前用例创建的今日 am 行（已带 actual）→ 重置回待回填态
  await MarketOutlook.update(
    { actualChangePct: null, hit: null },
    { where: { tradeDate: beijingToday(), direction: 'tech', slot: 'am' } as any }
  )
  await service.saveRunResults({
    direction: 'tech',
    slot: 'am',
    quotes: [],
    outlook: { action: 'buy', conviction: 'medium', amountSuggestion: 500 }
  })
  // pm 行落库后改写为历史日期（模拟「昨晚 21 点的 pm 展望」）
  const s2 = await service.saveRunResults({
    direction: 'tech',
    slot: 'pm',
    quotes: [],
    outlook: { action: 'reduce', conviction: 'low', amountSuggestion: 500 }
  })
  await MarketOutlook.update({ tradeDate: OUTLOOK_DATE }, { where: { id: (s2.outlook as any).id } })

  const out = await service.backfillOutcomes()
  assert.ok(out.filled >= 2, `至少回填 2 条（实际 ${out.filled}：${out.details.join(';')}）`)
  const amRow: any = await MarketOutlook.findOne({
    where: { tradeDate: beijingToday(), direction: 'tech', slot: 'am' } as any,
    raw: true
  })
  assert.equal(Number(amRow.actualChangePct), 1.01)
  assert.equal(Number(amRow.hit), 1) // buy 看涨 + 实际 +1.01% → hit
  const pmRow: any = await MarketOutlook.findOne({ where: { tradeDate: OUTLOOK_DATE, slot: 'pm' } as any, raw: true })
  assert.equal(Number(pmRow.actualChangePct), 1.01)
  assert.equal(Number(pmRow.hit), 0) // reduce 看跌 + 实际 +1.01% → miss
})

dbTest('hitStats：聚合返回且命中率在合法区间', async () => {
  const stats = await service.repo.hitStats('tech')
  assert.ok(stats.total >= 1)
  assert.ok(stats.hitRate === null || (stats.hitRate >= 0 && stats.hitRate <= 100))
  // 2026-11-19 hold 拆分：字段存在（向后兼容新增），各计数非负
  assert.ok(typeof stats.holdCount === 'number' && stats.holdCount >= 0)
  assert.ok(stats.pendingCount >= 0)
})

dbTest('hitStats hold 拆分：hold 行计入 holdCount 不计入 pendingCount（语义拆分回归）', async () => {
  // 前后差值断言（绝对计数会被同文件前序用例的 tech 存量行干扰）：
  // 独立日期直建三行，绕开 uk (tradeDate,direction,slot) 与 saveRunResults 的 find-then-write 复用
  const D_BUY = '2000-01-02'
  const D_REDUCE = '2000-01-03'
  const D_HOLD = '2000-01-04'
  const before = await service.repo.hitStats('tech')
  await MarketOutlook.bulkCreate(
    [
      // buy 待回填：hit=null 且 action≠hold → 计入 pendingCount
      { tradeDate: D_BUY, direction: 'tech', slot: 'am', benchmarkSymbol: '1.000688', action: 'buy', conviction: 'medium', hit: null, actualChangePct: null },
      // reduce 已回填 miss：hit=false → 计入 missCount
      { tradeDate: D_REDUCE, direction: 'tech', slot: 'pm', benchmarkSymbol: '1.000688', action: 'reduce', conviction: 'low', hit: false, actualChangePct: 1.01 },
      // hold 已回填：hit 恒 null（computeHit 观望不判胜负）→ 计入 holdCount，不计 pending
      { tradeDate: D_HOLD, direction: 'tech', slot: 'am', benchmarkSymbol: '1.000688', action: 'hold', conviction: 'low', hit: null, actualChangePct: 1.01 }
    ] as any,
    { updateOnDuplicate: ['action'] }
  )
  const after = await service.repo.hitStats('tech')
  assert.equal(after.holdCount - before.holdCount, 1, 'hold 行计入 holdCount')
  assert.equal(after.pendingCount - before.pendingCount, 1, 'buy 待回填计入 pendingCount（hold 不计）')
  assert.equal(after.missCount - before.missCount, 1, 'reduce miss 计入 missCount')
  assert.equal(after.hitCount - before.hitCount, 0, '本批无新增 hit')
  // 恒等式：total = hit + miss + pending(buy/reduce 未回填) + hold
  assert.equal(after.total, after.hitCount + after.missCount + after.pendingCount + after.holdCount)
})
