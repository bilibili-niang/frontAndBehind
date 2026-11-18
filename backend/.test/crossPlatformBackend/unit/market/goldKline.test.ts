/**
 * 黄金细粒度 K 线解析单测（M5 盘中细粒度 + M6 历史回补，.docs/11-18/黄金金价历史回补与五分钟档需求.md §10）
 *
 * 数据源：fixtures/market/em-gold-kline-{day,hour,minute}-au9999*.json（2026-11-18 push2his 真实响应，
 * day 为全量 5565 根截存前 300 根——源端对 lmt 参数忽略、恒返回档位全量）。
 * 覆盖：day/hour/min5/minute 四档归一断言 + 档位与行格式错配 + 改版征兆（klines 缺失/行格式漂移/非字符串行）抛错不静默。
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

test('日线 fixture 归一：行无时分归一 00:00:00 起点、全历史首根断言', () => {
  const bars = parseSgxKline(load('em-gold-kline-day-au9999-lmt300').body, { sourceId: 'AU9999', productName: '黄金9999', granularity: 'day' })
  assert.equal(bars.length, 300) // fixture 截存前 300 根（源端全量 5565 根自 2004-01-02）
  const first = bars[0]
  assert.equal(first.granularity, 'day')
  assert.equal(first.barTime, '2004-01-02 00:00:00') // 日线无时分，起点归一自然日
  assert.equal(first.open, 111.0)
  assert.equal(first.close, 111.18)
  assert.equal(first.high, 111.2)
  assert.equal(first.low, 111.0)
  assert.equal(first.volume, 50)
  assert.equal(first.amount, 5550000.0)
})

test('5 分钟档归一：klt=5 行带时分（同分钟系格式），granularity 落 min5', () => {
  const json = { data: { klines: ['2026-11-17 20:01,833.00,833.18,833.50,832.90,1024,853150.00,0.42'] } }
  const bars = parseSgxKline(json, { sourceId: 'AU9999', granularity: 'min5' })
  assert.equal(bars.length, 1)
  assert.equal(bars[0].granularity, 'min5')
  assert.equal(bars[0].barTime, '2026-11-17 20:01')
  assert.equal(bars[0].close, 833.18)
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

test('行格式漂移/档位错配抛错并点名品种与档位', () => {
  const badDate = { data: { klines: ['2026-11-05,887.00,885.49,887.00,880.00,4518,39956067.00,0.81'] } }
  assert.throws(() => parseSgxKline(badDate, { sourceId: 'AU9999', granularity: 'hour' }), /格式漂移（AU9999\/hour）/)

  // 档位期望唯一口径：day 档收到带时分行 = 格式漂移（不是静默收下）
  const dayWithTime = { data: { klines: ['2026-11-05 21:00,887.00,885.49,887.00,880.00,4518,39956067.00,0.81'] } }
  assert.throws(() => parseSgxKline(dayWithTime, { sourceId: 'AU9999', granularity: 'day' }), /格式漂移（AU9999\/day）/)

  const shortLine = { data: { klines: ['2026-11-05 21:00,887.00'] } }
  assert.throws(() => parseSgxKline(shortLine, { sourceId: 'AUTD', granularity: 'hour' }), /格式漂移（AUTD\/hour）/)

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
