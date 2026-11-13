/**
 * marketSave 节点单测（附录 C.3b 门禁）
 *
 * 覆盖：三表全量落库（outlook 金额档位收敛 800→1000）、outlookRef 未配置仅存行情新闻、
 * outlook 非法（action 越界）→ 行情已落库后抛 NodeRunError、配置错误 fail fast。
 * 连不上开发库自动 skip；测试数据 __SAVE__ 标记 + after 清理。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/market/marketSaveNode.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'

import seq from '@/config/db'
import MarketQuoteDaily from '@/schema/market/MarketQuoteDaily'
import MarketNews from '@/schema/market/MarketNews'
import MarketOutlook from '@/schema/market/MarketOutlook'
import { marketSaveNode, resolveSlot } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/marketSave'
import { NodeRunError } from '../../../../apps/crossPlatformBackend/src/service/Workflow/types'

const TEST_SYMBOL = '__SAVE_SYM__'
const TEST_NEWS_TITLE = '__SAVE__ 落库节点标题验证'
const testStartedAt = new Date()
let dbUp = false

const todayStr = (): string => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)

const makeCtx = (config: Record<string, any>): any => ({
  config,
  vars: {
    pull: {
      quotes: [
        {
          direction: 'bond_dividend_lowvol',
          symbol: TEST_SYMBOL,
          symbolName: '落库测试标的',
          source: 'eastmoney',
          tradeDate: todayStr(),
          open: 1.3,
          high: 1.35,
          low: 1.29,
          close: 1.327,
          prevClose: 1.326,
          changePct: 0.08,
          volume: 100,
          turnover: 1000,
          extra: {}
        }
      ]
    },
    np: {
      news: [
        {
          direction: 'bond_dividend_lowvol',
          source: 'cls',
          title: TEST_NEWS_TITLE,
          summary: '摘要',
          url: null,
          publishedAt: new Date('2026-11-09T08:00:00+08:00'),
          extra: {}
        }
      ]
    },
    llm: { value: null as any }
  },
  signal: new AbortController().signal,
  nodeId: 'save1',
  nodeName: '行情落库',
  runId: null
})

before(async () => {
  try {
    await Promise.race([
      seq.authenticate(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('db timeout')), 4000))
    ])
    await seq.sync()
    dbUp = true
  } catch {
    dbUp = false
  }
})

after(async () => {
  if (!dbUp) return
  await MarketQuoteDaily.destroy({ where: { symbol: { [Op.like]: '__SAVE_SYM__%' } } as any })
  await MarketNews.destroy({ where: { title: { [Op.like]: '__SAVE__%' } } as any })
  // 研判行清理限定本文件方向（并发文件隔离：marketService.test.ts 用 tech，本文件全用 bond 方向）
  await MarketOutlook.destroy({ where: { createdAt: { [Op.gte]: testStartedAt }, direction: 'bond_dividend_lowvol' } as any })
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

dbTest('全量落库：行情+新闻+研判（金额档位收敛 800→1000）', async () => {
  const ctx = makeCtx({
    direction: 'bond_dividend_lowvol',
    slot: 'am',
    quotesRef: '{{pull.quotes}}',
    newsRef: '{{np.news}}',
    outlookRef: '{{llm.value}}'
  })
  ctx.vars.llm.value = { action: 'hold', conviction: 'medium', amountSuggestion: 800, reasons: '节点级测试' }
  const out = await marketSaveNode.run(ctx)
  assert.ok((out.quoteCount as number) >= 1)
  assert.ok((out.newsCount as number) >= 1)
  assert.ok((out.outlookId as number) > 0)
  const row: any = await MarketOutlook.findByPk(out.outlookId, { raw: true })
  assert.equal(Number(row.amountSuggestion), 1000)
  assert.equal(row.reasons, '节点级测试')
})

dbTest('outlookRef 引用未产出（null）：仅存行情与新闻，outlookId=null 不报错', async () => {
  const ctx = makeCtx({ direction: 'bond_dividend_lowvol', slot: 'am', quotesRef: '{{pull.quotes}}', newsRef: '{{np.news}}', outlookRef: '{{llm.value}}' })
  const out = await marketSaveNode.run(ctx) // llm.value = null → 跳过研判
  assert.ok((out.quoteCount as number) >= 1)
  assert.equal(out.outlookId, null)
})

dbTest('outlook 非法（action 越界）：行情已落库后抛 NodeRunError（fail fast 暴露 LLM 契约违约）', async () => {
  const ctx = makeCtx({ direction: 'bond_dividend_lowvol', slot: 'am', quotesRef: '{{pull.quotes}}', outlookRef: '{{llm.value}}' })
  ctx.vars.llm.value = { action: 'allin', conviction: 'high' }
  await assert.rejects(() => marketSaveNode.run(ctx), NodeRunError)
  const rows = await MarketQuoteDaily.findAll({ where: { symbol: TEST_SYMBOL } as any, raw: true })
  assert.ok(rows.length >= 1) // 行情先落库原则
})

dbTest('配置错误：slot 非法 → NodeRunError', async () => {
  await assert.rejects(() => marketSaveNode.run(makeCtx({ direction: 'bond_dividend_lowvol', slot: 'noon', quotesRef: '{{pull.quotes}}' })), NodeRunError)
})

dbTest('配置错误：quotesRef 解析结果非数组（对象）→ NodeRunError', async () => {
  const ctx = makeCtx({ direction: 'bond_dividend_lowvol', slot: 'am', quotesRef: '{{llm.value}}' })
  ctx.vars.llm.value = { not: 'array' }
  await assert.rejects(() => marketSaveNode.run(ctx), NodeRunError)
})

test('纯配置校验（无需 DB）：缺必填配置 → NodeRunError', async () => {
  // 必填口径以 run() 的 requireConfig(['direction']) 为准：
  // slot 2026-11-09 改非必填（缺省自动判定）、quotesRef 2026-11-10 可选化（纯新闻落库合法）。
  // 缺 direction 才是缺必填；纯校验在触网前 fail fast
  await assert.rejects(() => marketSaveNode.run(makeCtx({})), /缺少必填配置：direction/)
})

dbTest('纯新闻落库：quotesRef 缺省合法（回归 55334017 可选化，不抛缺必填）', async () => {
  // 只带 newsRef 的 save_news 形态（生产 def42 即此形态）必须能过必填校验：
  // 此前 configSchema 标 required:true 与 run() 的 requireConfig(['direction']) 漂移，
  // 画布 NodeConfigDrawer save() 硬阻断、该节点配不出来。
  await assert.doesNotReject(() =>
    marketSaveNode.run(makeCtx({ direction: 'bond_dividend_lowvol', newsRef: '{{np.news}}' }))
  )
})

// ---------- 纯函数：slot 自动判定（单定义双时点触发，C.11） ----------

test('resolveSlot：显式直通 / 空串按 15 点界自动 / 非法值 null', () => {
  assert.equal(resolveSlot('am'), 'am')
  assert.equal(resolveSlot('pm'), 'pm')
  assert.equal(resolveSlot('', 9), 'am')
  assert.equal(resolveSlot('', 14), 'am')
  assert.equal(resolveSlot('', 15), 'pm')
  assert.equal(resolveSlot('', 21), 'pm')
  assert.equal(resolveSlot('noon'), null)
  assert.equal(resolveSlot('AM'), null, '大小写敏感，防呆')
})
