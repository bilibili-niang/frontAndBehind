/**
 * marketPull 节点单测（附录 C.3 门禁）：mock fetch ——
 * 全源聚合（kline 主路径 + 实时同日覆盖）、单源失败降级（sourceStatus 不抛整轮）、未知源、配置错误。
 * 纯 mock，不发真实请求。腾讯原始文本用 ASCII 名称合成（GBK 解码在真实链路，parser 层已用真实样本覆盖）。
 * 运行：cd backend/apps/crossPlatformBackend && pnpm exec tsx --test ../../.test/crossPlatformBackend/unit/market/marketPullNode.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { marketPullNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/marketPull'
import { NodeRunError } from '../../../../apps/crossPlatformBackend/src/service/Workflow/types'

const FIXTURE_DIR = join(__dirname, '../../fixtures/market')
const load = (n: string): any => JSON.parse(readFileSync(join(FIXTURE_DIR, `${n}.json`), 'utf-8'))

const asRes = (body: string | Buffer) => ({
  ok: true,
  status: 200,
  arrayBuffer: async () => (typeof body === 'string' ? Buffer.from(body, 'utf-8') : body)
})

const realFetch = global.fetch
test.afterEach(() => {
  global.fetch = realFetch
})

/** 按 URL 片段路由的 fetch mock；未命中即抛错（防测试静默走真网络） */
const mockFetchByUrl = (routes: Array<[string, () => any]>) => {
  global.fetch = (async (url: any) => {
    const hit = routes.find(([frag]) => String(url).includes(frag))
    if (!hit) throw new Error(`mock 未覆盖 URL：${url}`)
    return hit[1]()
  }) as any
}

const makeCtx = (config: Record<string, any>): any => ({
  config,
  vars: {},
  signal: new AbortController().signal,
  nodeId: 't1',
  nodeName: '行情全源并采'
})

test('全源聚合：eastmoney（kline 主路径 + 实时同日覆盖）与 tencent 均成功', async () => {
  mockFetchByUrl([
    ['push2his', async () => asRes(Buffer.from(JSON.stringify(load('em-kline-588000').body)))],
    ['stock/get', async () => asRes(Buffer.from(JSON.stringify(load('em-quote-588000-ut').body)))],
    ['qt.gtimg.cn', async () => {
      const parts = new Array(38).fill('1')
      parts[1] = 'KC50ETF'
      parts[2] = '588000'
      parts[3] = '1.327'
      parts[4] = '1.326'
      parts[5] = '1.337'
      parts[6] = '53315029'
      parts[30] = '20261109161454'
      parts[31] = '0.001'
      parts[32] = '0.08'
      parts[33] = '1.350'
      parts[34] = '1.324'
      parts[37] = '712777'
      return asRes(`v_sh588000="${parts.join('~')}";`)
    }]
  ])
  const out = await marketPullNode.run(makeCtx({
    direction: 'tech',
    sources: JSON.stringify([
      { source: 'eastmoney', secids: ['1.588000'] },
      { source: 'tencent', codes: ['sh588000'] }
    ]),
    concurrency: 2
  }))
  assert.equal(out.sourceStatus.eastmoney, 'ok')
  assert.equal(out.sourceStatus.tencent, 'ok')
  assert.equal(out.okCount, 2)
  assert.equal(out.failCount, 0)
  const quotes = out.quotes as any[]
  assert.equal(quotes.length, 2) // em 只取 kline 末根 1 条 + tencent 1 条
  const em = quotes.find(q => q.source === 'eastmoney')
  assert.equal(em.tradeDate, '2026-11-09')
  assert.equal(em.close, 1.327) // 实时 quote 同日覆盖
  assert.equal(em.prevClose, 1.326)
  const tc = quotes.find(q => q.source === 'tencent')
  assert.equal(tc.symbol, '588000')
  assert.equal(tc.volume, 5331502900) // 手 → 股归一
})

test('单源失败不中断整轮：fund 源网络抛错 → 标 failed，其余源照常落 quotes', async () => {
  mockFetchByUrl([
    ['push2his', async () => asRes(Buffer.from(JSON.stringify(load('em-kline-588000').body)))],
    ['stock/get', async () => asRes(Buffer.from(JSON.stringify(load('em-quote-588000-ut').body)))],
    ['api.fund.eastmoney.com', async () => {
      throw new Error('network down')
    }]
  ])
  const out = await marketPullNode.run(makeCtx({
    direction: 'tech',
    sources: JSON.stringify([
      { source: 'eastmoney', secids: ['1.588000'] },
      { source: 'fund', codes: ['110022'] }
    ])
  }))
  assert.equal(out.sourceStatus.eastmoney, 'ok')
  assert.match(String(out.sourceStatus.fund), /^failed:/)
  assert.equal(out.failCount, 1)
  assert.ok((out.quotes as any[]).length >= 1)
})

test('未知源名：记入 sourceStatus failed，不抛整轮异常', async () => {
  const out = await marketPullNode.run(makeCtx({
    direction: 'tech',
    sources: JSON.stringify([{ source: 'xueqiu' }])
  }))
  assert.match(String(out.sourceStatus.xueqiu), /^failed:/)
  assert.equal(out.failCount, 1)
  assert.equal((out.quotes as any[]).length, 0)
})

test('配置错误：sources 非法 JSON → NodeRunError（fail fast）', async () => {
  await assert.rejects(
    () => marketPullNode.run(makeCtx({ direction: 'tech', sources: 'not-json' })),
    NodeRunError
  )
})

test('配置错误：direction 插值未命中 → 插值器 fail fast 抛错', async () => {
  await assert.rejects(
    () => marketPullNode.run(makeCtx({ direction: '{{nope.miss}}', sources: '[]' })),
    /变量引用未命中/
  )
})
