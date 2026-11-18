/**
 * 黄金盘中细粒度 K 线解析单测（黄金盘中细粒度行情，.docs/11-18/黄金盘中细粒度行情需求.md §10）
 *
 * 数据源：fixtures/market/em-gold-kline-{hour,minute}-au9999.json（2026-11-18 push2his 真实响应）。
 * 覆盖：hour/minute 两档归一断言 + 改版征兆（klines 缺失/行格式漂移/非字符串行）抛错不静默。
 * 纯函数测试，不连数据库、不发真实请求。
 * 运行：cd backend/apps/crossPlatformBackend && pnpm exec tsx --test ../../.test/crossPlatformBackend/unit/market/goldKline.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { parseSgxKline } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/bankGold/sgx'

const FIXTURE_DIR = join(__dirname, '../../fixtures/market')
const load = (name: string): any => JSON.parse(readFileSync(join(FIXTURE_DIR, `${name}.json`), 'utf-8'))

test('小时线 fixture 归一：113 根，首根 OHLC/成交量断言', () => {
  const bars = parseSgxKline(load('em-gold-kline-hour-au9999').body, { sourceId: 'AU9999', productName: '黄金9999', granularity: 'hour' })
  assert.equal(bars.length, 113)
  const first = bars[0]
  assert.equal(first.barTime, '2026-11-05 21:00')
  assert.equal(first.open, 887.0)
  assert.equal(first.close, 885.49)
  assert.equal(first.high, 887.0)
  assert.equal(first.low, 880.0)
  assert.equal(first.volume, 4518)
  assert.equal(first.amount, 39956067.0)
  assert.equal(first.sourceType, 'sgx')
  assert.equal(first.granularity, 'hour')
  assert.equal(first.productName, '黄金9999')
})

test('分钟线 fixture 归一：barTime 带时分、零成交量保留 0 不当 null', () => {
  const bars = parseSgxKline(load('em-gold-kline-minute-au9999').body, { sourceId: 'AU9999', granularity: 'minute' })
  assert.ok(bars.length > 100)
  const first = bars[0]
  assert.equal(first.granularity, 'minute')
  assert.match(first.barTime, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
  // 夜盘首根 volume=0 是真实值（源端 0），barNum 只把空串/非数值转 null
  assert.equal(first.volume, 0)
  assert.equal(first.productName, null) // 未传时保持 null，不造假名
})

test('klines 缺失（接口改版/无效 secid）抛错，空数组视为无 bar 正常返回', () => {
  assert.throws(
    () => parseSgxKline({ data: null }, { sourceId: 'AU9999', granularity: 'hour' }),
    /K 线无数据/
  )
  // 空数组是合法「本轮无 bar」响应（pullIntraday 跳过），不是改版征兆
  const empty = parseSgxKline({ data: { klines: [] } }, { sourceId: 'AU9999', granularity: 'hour' })
  assert.equal(empty.length, 0)
})

test('行格式漂移（日期缺时分/列不足）抛错并点名品种', () => {
  const badDate = { data: { klines: ['2026-11-05,887.00,885.49,887.00,880.00,4518,39956067.00,0.81'] } }
  assert.throws(() => parseSgxKline(badDate, { sourceId: 'AU9999', granularity: 'hour' }), /格式漂移（AU9999）/)

  const shortLine = { data: { klines: ['2026-11-05 21:00,887.00'] } }
  assert.throws(() => parseSgxKline(shortLine, { sourceId: 'AUTD', granularity: 'hour' }), /格式漂移（AUTD）/)

  const nonString = { data: { klines: [12345] } }
  assert.throws(() => parseSgxKline(nonString, { sourceId: 'AU9999', granularity: 'hour' }), /非字符串（AU9999）/)
})

test('数值列空串归 null（不造 0 与真实 0 混淆）', () => {
  const json = { data: { klines: ['2026-11-05 21:00,,,887.00,880.00,,0.00,0.81'] } }
  const bars = parseSgxKline(json, { sourceId: 'AU9999', granularity: 'hour' })
  assert.equal(bars.length, 1)
  assert.equal(bars[0].open, null)
  assert.equal(bars[0].close, null)
  assert.equal(bars[0].volume, null)
  assert.equal(bars[0].high, 887.0)
  assert.equal(bars[0].low, 880.0)
  assert.equal(bars[0].amount, 0) // '0.00' 是有效数值
})
