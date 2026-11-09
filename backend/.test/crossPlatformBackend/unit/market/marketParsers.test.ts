/**
 * marketParsers 单测（fixture 先行，需求 §9.4 / 附录 C.2）
 *
 * 数据源：backend/.test/crossPlatformBackend/fixtures/market/ 下 28 份 S0 真实样本（含四轮原始文本补采）。
 * 覆盖：每源 parse 归一断言 + 改版征兆用例（字段缺失/格式漂移 → MarketParseError，禁止静默错值）。
 * 纯函数测试，不连数据库、不发真实请求。
 * 运行：cd backend/apps/crossPlatformBackend && pnpm exec tsx --test ../../.test/crossPlatformBackend/unit/market/marketParsers.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { MarketParseError, beijingDateFromUnix, dedupeNews, type NormalizedNews } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/normalize'
import { parseEmFastNews, parseEmKline, parseEmQuote, parseFundSuggest } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/eastmoney'
import { parseTencentText } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/tencent'
import { parseSinaText } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/sina'
import { parseFundGzText, parseFundNav } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/fund'
import { buildClsSign, parseClsRoll } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/cls'
import { parseWscLives } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/wallstreetcn'
import { parseJin10FlashJs, parseJin10Items } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/jin10'
import { parseSinaZhibo } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketParsers/sinaZhibo'

const FIXTURE_DIR = join(__dirname, '../../fixtures/market')
const load = (name: string): any => JSON.parse(readFileSync(join(FIXTURE_DIR, `${name}.json`), 'utf-8'))
const raw = (name: string): string => load(name).body.raw

// ---------- 东财：实时行情 ----------

test('EM 实时行情（ETF 全字段）归一', () => {
  const q = parseEmQuote(load('em-quote-588000').body, { direction: 'tech' })
  assert.equal(q.symbol, '588000')
  assert.equal(q.symbolName, '科创50ETF华夏')
  assert.equal(q.source, 'eastmoney')
  assert.equal(q.close, 1.327)
  assert.equal(q.open, 1.337)
  assert.equal(q.high, 1.35)
  assert.equal(q.low, 1.324)
  assert.equal(q.prevClose, 1.326)
  assert.equal(q.changePct, 0.08)
  assert.equal(q.volume, 5331502900) // f47 手 → ×100 股
  assert.equal(q.turnover, 7127767172)
})

test('EM 实时行情（带 ut）tradeDate 取 f86 unix → 北京日期', () => {
  const q = parseEmQuote(load('em-quote-588000-ut').body, { direction: 'tech' })
  assert.equal(q.tradeDate, '2026-11-09') // f86=1794211914
})

test('EM 实时行情：利率稀疏字段（171.CN10Y）不硬造 OHLC', () => {
  const q = parseEmQuote(load('em-cn10y-b').body, { direction: 'bond_dividend_lowvol' })
  assert.equal(q.close, 1.5929)
  assert.equal(q.prevClose, 1.5933)
  assert.equal(q.changePct, -0.03)
  assert.equal(q.open, null)
  assert.equal(q.high, null)
})

test('EM 实时行情：改版征兆（缺 f43）抛 MarketParseError 而非静默错值', () => {
  assert.throws(() => parseEmQuote({ data: { f57: '588000' } }, { direction: 'tech' }), MarketParseError)
})

// ---------- 东财：日 K（tradeDate 主路径） ----------

test('EM 日 K（588000）逐根归一 + prevClose 链', () => {
  const bars = parseEmKline(load('em-kline-588000').body, { direction: 'tech' })
  assert.equal(bars.length, 5)
  const last = bars[4]
  assert.equal(last.tradeDate, '2026-11-09')
  assert.equal(last.open, 1.337)
  assert.equal(last.close, 1.327)
  assert.equal(last.high, 1.35)
  assert.equal(last.low, 1.324)
  assert.equal(last.prevClose, 1.326) // 前一根 close
  assert.equal(last.changePct, 0.08) // 列 9
  assert.equal(last.volume, 5331502900)
  assert.equal(last.turnover, 7127767172)
  assert.equal(bars[0].prevClose, 1.26) // 首根用 preKPrice
})

test('EM 日 K：利率（171.CN10Y）与指数（2.H30269）均支持且自带日期', () => {
  const r = parseEmKline(load('em-kline-cn10y').body, { direction: 'bond_dividend_lowvol' })
  assert.equal(r[r.length - 1].tradeDate, '2026-11-09')
  assert.equal(r[r.length - 1].close, 1.5929)
  const idx = parseEmKline(load('em-kline-h30269').body, { direction: 'bond_dividend_lowvol' })
  assert.equal(idx[idx.length - 1].close, 11345.8)
})

test('EM 日 K：改版征兆（空 klines）抛 MarketParseError', () => {
  assert.throws(() => parseEmKline({ data: { code: '588000', klines: [] } }, { direction: 'tech' }), MarketParseError)
})

test('beijingDateFromUnix 边界（北京时间日界）', () => {
  // 2026-11-09 16:11:54 北京 = 08:11:54 UTC
  assert.equal(beijingDateFromUnix(1794211914), '2026-11-09')
})

// ---------- 腾讯 ----------

test('腾讯原始 GBK 文本解析（四轮原始样本）', () => {
  const list = parseTencentText(raw('tencent-quote-raw'), { direction: 'tech' })
  assert.equal(list.length, 1)
  const q = list[0]
  assert.equal(q.symbol, '588000')
  assert.equal(q.symbolName, '科创50ETF华夏')
  assert.equal(q.tradeDate, '2026-11-09')
  assert.equal(q.close, 1.327)
  assert.equal(q.prevClose, 1.326)
  assert.equal(q.open, 1.337)
  assert.equal(q.high, 1.35)
  assert.equal(q.low, 1.324)
  assert.equal(q.changePct, 0.08)
  assert.equal(q.volume, 5331502900) // 手 → ×100 股
  assert.equal(q.turnover, 7127770000) // 万元 → ×1e4 元
})

test('腾讯：改版征兆（字段段数不足）抛 MarketParseError', () => {
  assert.throws(() => parseTencentText('v_sh588000="1~科创50ETF~588000~1.3";'), MarketParseError)
})

// ---------- 新浪 ----------

test('新浪原始文本解析（四轮原始样本，Referer 语义在 fetch 层）', () => {
  const list = parseSinaText(raw('sina-quote-raw'), { direction: 'tech' })
  assert.equal(list.length, 1)
  const q = list[0]
  assert.equal(q.symbol, '588000')
  assert.equal(q.tradeDate, '2026-11-09')
  assert.equal(q.close, 1.327)
  assert.equal(q.prevClose, 1.326)
  assert.equal(q.volume, 5331502855) // 新浪原始即股
  assert.equal(q.turnover, 7127767172) // 原始即元
  assert.equal(q.changePct, 0.0754) // 无现成列，按 prevClose 计算
})

test('新浪：改版征兆（列数不足）抛 MarketParseError', () => {
  assert.throws(() => parseSinaText('var hq_str_sh588000="科创50ETF,1.337";'), MarketParseError)
})

// ---------- 基金 ----------

test('基金净值 f10/lsjz 归一（FSRQ/DWJZ/JZZZL）', () => {
  const q = parseFundNav(load('fund-lsjz').body, { direction: 'tech', symbol: '110022' })
  assert.equal(q.symbol, '110022')
  assert.equal(q.tradeDate, '2026-11-06')
  assert.equal(q.close, 3.005)
  assert.equal(q.changePct, 0.07)
  assert.notEqual(q.prevClose, null)
})

test('基金估值 fundgz：JSONP 正样本归一', () => {
  const js = 'jsonpgz({"fundcode":"110022","name":"易方达优质精选","dwjz":"3.0050","jzrq":"2026-11-06","gsz":"3.0100","gszzl":"0.17","gztime":"2026-11-09 15:00"});'
  const q = parseFundGzText(js, { direction: 'tech' })
  assert.equal(q.symbol, '110022')
  assert.equal(q.close, 3.01)
  assert.equal(q.prevClose, 3.005)
  assert.equal(q.changePct, 0.17)
  assert.equal(q.tradeDate, '2026-11-09')
  assert.equal(q.extra.isEstimate, true)
})

test('基金估值 fundgz：盘后/改版（404 HTML 留档样本）抛 MarketParseError', () => {
  assert.throws(() => parseFundGzText(raw('fundgz-estimate'), { direction: 'tech' }), MarketParseError)
})

// ---------- 财联社 ----------

test('cls 签名算法与 S0 fixture 期望逐字一致', () => {
  const sign = buildClsSign({
    app: 'CailianpressWeb',
    category: '',
    last_time: '1794211829',
    os: 'web',
    refresh_type: '1',
    rn: '20',
    sv: '7.8.3'
  })
  assert.equal(sign, '5b4a5c6d08f833a556be64013c1404ef')
})

test('cls 电报解析（roll_data → 归一新闻）', () => {
  const list = parseClsRoll(load('cls-v1-roll').body, { direction: 'tech' })
  assert.equal(list.length, 20)
  const first = list[0]
  assert.equal(first.source, 'cls')
  assert.ok(first.title.includes('港股收盘'))
  assert.equal(first.url, 'https://www.cls.cn/detail/2529039')
  assert.ok(first.publishedAt instanceof Date)
  assert.equal(first.publishedAt!.toISOString().slice(0, 10), '2026-11-09')
})

test('cls：改版征兆（errno 非 0）抛 MarketParseError', () => {
  assert.throws(() => parseClsRoll({ errno: 403, msg: 'denied' }, { direction: 'tech' }), MarketParseError)
})

// ---------- 华尔街见闻 ----------

test('wsc 直播解析（content_text 纯文本）', () => {
  const list = parseWscLives(load('wsc-lives').body, { direction: 'bond_dividend_lowvol' })
  assert.equal(list.length, 20)
  const first = list[0]
  assert.equal(first.source, 'wallstreetcn')
  assert.ok(first.summary!.includes('商务部'))
  assert.ok(first.publishedAt instanceof Date)
})

// ---------- 金十 ----------

test('金十 flash_newest.js 数组提取 + 条目归一', () => {
  const fixtureItems = load('jin10-flash').body
  const rawJs = `var vars = ${JSON.stringify(fixtureItems)};`
  const items = parseJin10Items(parseJin10FlashJs(rawJs), { direction: 'tech' })
  assert.ok(items.length >= 2)
  const first = items[0]
  assert.equal(first.source, 'jin10')
  assert.ok(first.summary!.includes('港股收盘'))
  assert.equal(first.publishedAt!.toISOString().slice(0, 10), '2026-11-09')
  assert.equal(first.extra.important, true)
})

test('金十：改版征兆（无数组体）抛 MarketParseError', () => {
  assert.throws(() => parseJin10FlashJs('document.write("hello")'), MarketParseError)
})

// ---------- 新浪 7×24 ----------

test('新浪 7×24 解析（【】标题提取 + create_time 北京墙钟）', () => {
  const list = parseSinaZhibo(load('sina-zhibo-7x24').body, { direction: 'tech' })
  assert.ok(list.length >= 2)
  const first = list[0]
  assert.equal(first.source, 'sina')
  assert.equal(first.title, '港股收盘：恒生指数跌0.13%，恒生科技指数跌0.92%')
  assert.equal(first.publishedAt!.toISOString().slice(0, 10), '2026-11-09')
})

// ---------- 东财快讯 ----------

test('EM 快讯解析（title/summary/showTime）', () => {
  const list = parseEmFastNews(load('em-fastnews').body, { direction: 'tech' })
  assert.equal(list.length, 20)
  const first = list[0]
  assert.equal(first.title, '美媒：“反数据中心”或进入2028总统选举议程')
  assert.equal(first.publishedAt!.toISOString().slice(0, 10), '2026-11-09')
})

// ---------- 基金联想 ----------

test('fundsuggest 响应解析（ErrCode/Datas/FundBaseInfo）', () => {
  const candidates = parseFundSuggest(JSON.parse(raw('fundsuggest-kechuang50')))
  assert.ok(candidates.length > 0)
  const first = candidates[0]
  assert.equal(first.code, '019385')
  assert.equal(first.name, '东财科创50A')
  assert.equal(first.company, '东财基金')
  assert.ok(candidates.some(c => c.code === '588000'), '联想结果应含场内 ETF 588000')
})

test('fundsuggest：改版征兆（ErrCode 非 0）抛 MarketParseError', () => {
  assert.throws(() => parseFundSuggest({ ErrCode: 403, Datas: [] }), MarketParseError)
})

// ---------- 跨源去重 ----------

test('dedupeNews：同源重复合并留首条；跨源相似保留并标记 multiSourceConfirmed', () => {
  const mk = (source: string, title: string): NormalizedNews => ({
    direction: 'tech',
    source,
    title,
    summary: null,
    url: null,
    publishedAt: null,
    extra: {}
  })
  // 同源重复（仅标点差异）→ 合并为 1 条
  const sameSource = dedupeNews([
    mk('cls', '港股收盘：恒生科技指数跌近1% 美团下挫逾6%'),
    mk('cls', '港股收盘：恒生科技指数跌近1%！美团下挫逾6%')
  ])
  assert.equal(sameSource.length, 1)
  // 跨源相似 → 两条都保留（LLM 多源加权依据），双方标记 multiSourceConfirmed
  const crossSource = dedupeNews([
    mk('cls', '港股收盘：恒生科技指数跌近1% 美团下挫逾6%'),
    mk('wallstreetcn', '港股收盘：恒生科技指数跌近1%！美团下挫逾6%'),
    mk('cls', '另一条完全不同的新闻标题关于利率走势')
  ])
  assert.equal(crossSource.length, 3)
  const confirmed = crossSource.filter(x => x.extra.multiSourceConfirmed === true)
  assert.equal(confirmed.length, 2)
  assert.deepEqual(confirmed[0].extra.matchedSources, ['cls', 'wallstreetcn'])
})
