/**
 * 事件详情弹窗接口（.docs/11-16/事件详情弹窗需求.md §6）
 *
 * 覆盖：①非法 id → 400 契约；②不存在 id → 404 契约；③自造行 → 200 全行字段 +
 * news 数组契约；④联表正确性（匹配到的原文 ⊆ events，未匹配标题不出现）。
 * 测试库 admin_project_test 无存量事件行——happy path 自造 __EVTDET__ 标记数据 + after 清理。
 * 业务错误口径 = HTTP 200 + body code（仓内既有契约，无中间件映射状态码）。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   cross-env NODE_ENV=test pnpm exec dotenv -e .env.development -- pnpm exec tsx --test ../../.test/crossPlatformBackend/http/market-event-detail.test.ts
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { Op } from 'sequelize'
import { buildApp, loginAdmin, authHeader } from '../helpers/http'
import { guardHooks, FAKE_NUMERIC_ID, assertEnvelope, assert } from './_shared'
import MarketEventImpact from '@/schema/market/MarketEventImpact'
import MarketNews from '@/schema/market/MarketNews'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

const TAG = '__EVTDET__'
const MATCHED_TITLE = `${TAG}匹配原文标题`
const UNMATCHED_TITLE = `${TAG}不存在的标题`

let token = ''
let seededId = 0

before(async () => {
  token = await loginAdmin()
  await MarketNews.create({
    direction: 'up', source: 'cls', title: MATCHED_TITLE,
    summary: '测试摘要', url: 'https://example.com/a', publishedAt: new Date(),
    multiSourceConfirmed: false, extra: null
  } as any)
  const impact = await MarketEventImpact.create({
    tradeDate: '2026-11-16', analyzedAt: new Date(), impact: 'high', direction: '利好',
    targets: ['半导体'], events: [MATCHED_TITLE, UNMATCHED_TITLE],
    targetsSnapshot: [{ symbol: '600519', name: 'x', changePct: 1.2 }],
    followT1: [{ symbol: '600519', name: 'x', changePct: 1.2 }],
    followT3: null, followT5: null, followFilledAt: new Date(),
    analysis: `${TAG} 分析`, promptVersion: 'v2', hitLevel: 'normal', sourceRunId: null
  } as any)
  seededId = impact.id
})

after(async () => {
  if (!seededId) return
  await MarketEventImpact.destroy({ where: { id: seededId } })
  await MarketNews.destroy({ where: { title: { [Op.like]: `%${TAG}%` } } as any })
})

test('① 非法 id（非数字）→ body code 400 + 统一契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/market/events/abc/detail')
    .set('Accept', 'application/json')
    .set(authHeader(token))

  assert.equal(res.status, 200, '业务错误走 HTTP 200 + body code（仓内契约）')
  assertEnvelope(res.body)
  assert.equal((res.body as any).success, false)
  assert.equal((res.body as any).code, 400)
})

test('② 不存在的 id → body code 404 + msg 事件不存在', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/market/events/${FAKE_NUMERIC_ID}/detail`)
    .set('Accept', 'application/json')
    .set(authHeader(token))

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal((res.body as any).success, false)
  assert.equal((res.body as any).code, 404)
  assert.equal((res.body as any).msg, '事件不存在')
})

test('③ 自造行 → 200：impact 全行关键字段 + news 数组契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/market/events/${seededId}/detail`)
    .set('Accept', 'application/json')
    .set(authHeader(token))

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  const body = res.body as any
  assert.equal(body.success, true)
  const { impact, news } = body.data ?? {}
  assert.equal(impact?.id, seededId, 'impact 主键回显')
  assert.equal(impact?.hitLevel, 'normal', 'hitLevel 透传（D 区徽章数据源）')
  assert.equal(impact?.promptVersion, 'v2', 'promptVersion 透传（A 区徽章数据源）')
  for (const key of ['tradeDate', 'analyzedAt', 'impact', 'direction', 'targets', 'events', 'targetsSnapshot', 'followT1', 'followFilledAt', 'analysis', 'sourceRunId']) {
    assert.ok(key in impact, `impact 应含 ${key}（详情弹窗 A~F 区数据源）`)
  }
  assert.ok(Array.isArray(news), 'news 必须是数组（匹配不到 = []）')
  for (const n of news) {
    for (const key of ['id', 'title', 'source', 'url', 'publishedAt', 'summary', 'multiSourceConfirmed']) {
      assert.ok(key in n, `news 项应含 ${key}`)
    }
  }
})

test('④ 联表正确性：匹配到的原文出现、未匹配标题不出现', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/market/events/${seededId}/detail`)
    .set('Accept', 'application/json')
    .set(authHeader(token))

  const body = res.body as any
  assert.equal(body.success, true)
  const titles: string[] = (body.data.news ?? []).map((n: any) => n.title)
  assert.ok(titles.includes(MATCHED_TITLE), '精确匹配的原文必须返回')
  assert.ok(!titles.includes(UNMATCHED_TITLE), '未匹配标题不得出现')
  assert.equal(body.data.news.length, 1, '只返回 events 内且库中存在的标题')
  for (const n of body.data.news) {
    assert.ok(body.data.impact.events.includes(n.title), `news 标题必须来自 events（${n.title}）`)
  }
})
