#!/usr/bin/env node
/**
 * S0 探针验证脚本 —— 市场情报自动化需求（.docs/11-09/市场情报自动化Workflow需求.md §9.1）
 *
 * 用途：对拟接入的行情/新闻/利率数据源逐一发真实请求，验证可达性、字段完备性，
 *       并将真实响应样本留存到 backend/.test/crossPlatformBackend/fixtures/market/。
 *
 * 运行：node .temp/market-s0-probe/s0-probe.mjs   （仓库根目录执行）
 * 产物：.temp/market-s0-probe/probe-report.json + fixtures/market/*.json
 *
 * 注意：仅低频探测（本轮一次性），礼貌 UA；探针失败不代表永久失败，结论回填需求文档。
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const FIXTURE_DIR = 'backend/.test/crossPlatformBackend/fixtures/market'
const REPORT_PATH = '.temp/market-s0-probe/probe-report.json'
const TIMEOUT_MS = 15000

const results = []
const decoded = (buf, charset) => {
  if (charset && /gbk|gb2312|gb18030/i.test(charset)) {
    try { return new TextDecoder('gbk').decode(buf) } catch { return new TextDecoder('utf-8').decode(buf) }
  }
  return new TextDecoder('utf-8').decode(buf)
}

/** 通用请求 + 记录 */
async function probe(def) {
  const started = Date.now()
  const rec = { id: def.id, source: def.source, purpose: def.purpose, url: def.url, ok: false, ms: 0, status: 0, note: '' }
  try {
    const res = await fetch(def.url, {
      method: def.method || 'GET',
      headers: def.headers || { 'User-Agent': UA },
      body: def.body,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    rec.status = res.status
    rec.ms = Date.now() - started
    const buf = Buffer.from(await res.arrayBuffer())
    const text = decoded(buf, res.headers.get('content-type'))
    if (!res.ok) {
      rec.ok = false
      rec.note = `HTTP ${res.status}；body 前 200 字：${text.slice(0, 200).replace(/\s+/g, ' ')}`
      return rec
    }
    const parsed = def.parse ? def.parse(text, rec) : { raw: text.slice(0, 500) }
    rec.ok = true
    rec.note = def.verify ? (def.verify(parsed, rec) || '字段核验通过') : '响应可解析'
    if (def.fixture) {
      mkdirSync(FIXTURE_DIR, { recursive: true })
      writeFileSync(path.join(FIXTURE_DIR, `${def.id}.json`), JSON.stringify({
        meta: { source: def.source, purpose: def.purpose, url: def.url, headers: def.headers || {}, fetchedAt: new Date().toISOString(), status: res.status },
        body: parsed
      }, null, 2), 'utf-8')
      rec.fixture = `${FIXTURE_DIR}/${def.id}.json`
    }
  } catch (e) {
    rec.ms = Date.now() - started
    rec.ok = false
    rec.note = `异常：${e?.name === 'TimeoutError' ? `超时(${TIMEOUT_MS}ms)` : e?.cause?.code || e?.message}`
  }
  return rec
}

const q4 = 'sh588000,sh513100,sh512890,sh511260' // 科创50ETF/纳指ETF/红利低波ETF/十年国债ETF

/** 腾讯行情文本解析（~ 分割） */
const parseTencent = (text) => {
  const lines = text.split('\n').filter(l => l.includes('v_sh') || l.includes('v_sz'))
  return lines.map(l => {
    const parts = l.split('~')
    return { code: parts[2], name: parts[1], price: parts[3], prevClose: parts[4], open: parts[5], volume: parts[6], high: parts[33], low: parts[34], changePct: parts[32], turnover: parts[37], date: parts[30] }
  })
}
/** 新浪行情文本解析（"," 分割） */
const parseSina = (text) => text.split('\n').filter(l => l.includes('hq_str')).map(l => {
  const m = l.match(/hq_str_\w+=(.)/)
  const f = l.slice(l.indexOf('=') + 1).replace(/"/g, '').split(',')
  return m && f.length > 1 ? { name: f[0], open: f[1], prevClose: f[2], price: f[3], high: f[4], low: f[5], volume: f[8], turnover: f[9], date: f[17] || '' } : { raw: l.trim().slice(0, 80) }
})

const probes = [
  // ===== 行情类 =====
  {
    id: 'em-quote-588000', source: 'eastmoney-push2', purpose: '主源：ETF 实时行情（科创50ETF）', fixture: true,
    url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=1.588000&invt=2&fltt=2&fields=f43,f44,f45,f46,f47,f48,f57,f58,f60,f168,f169,f170,f171',
    parse: t => JSON.parse(t),
    verify: d => {
      const p = d?.data
      const need = { 最新价: p?.f43, 昨收: p?.f60, 开盘: p?.f46, 最高: p?.f44, 最低: p?.f45, 涨跌幅: p?.f170, 成交量: p?.f47, 成交额: p?.f48 }
      const missing = Object.entries(need).filter(([, v]) => v === undefined || v === null || v === '-').map(([k]) => k)
      return missing.length === 0 ? `字段齐全：${p.f58} 最新 ${p.f43} 涨跌 ${p.f170}%` : `缺字段：${missing.join('、')}`
    }
  },
  {
    id: 'em-kline-588000', source: 'eastmoney-push2his', purpose: '主源：日 K 历史线（5 根）', fixture: true,
    url: 'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=1.588000&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61&klt=101&fqt=1&end=20500101&lmt=5',
    parse: t => JSON.parse(t),
    verify: d => (d?.data?.klines?.length >= 1 ? `K 线 ${d.data.klines.length} 根，首根：${d.data.klines[0]}` : 'klines 为空')
  },
  {
    id: 'tencent-quote', source: 'tencent-qt', purpose: '备源1：腾讯行情（4 标的一次拉取）', fixture: true,
    url: `https://qt.gtimg.cn/q=${q4}`,
    headers: { 'User-Agent': UA },
    parse: parseTencent,
    verify: d => (Array.isArray(d) && d.length >= 4 && d.every(x => x.price && x.name) ? `4 标的齐全，示例：${d[0].name} 价 ${d[0].price}` : '字段缺失')
  },
  {
    id: 'sina-quote', source: 'sina-hq', purpose: '备源2：新浪行情（带 Referer）', fixture: true,
    url: `https://hq.sinajs.cn/list=${q4}`,
    headers: { 'User-Agent': UA, Referer: 'https://finance.sina.com.cn' },
    parse: parseSina,
    verify: d => (Array.isArray(d) && d.filter(x => x.price).length >= 4 ? `4 标的齐全，示例：${d[0].name} 价 ${d[0].price}` : '字段缺失')
  },
  {
    id: 'sina-quote-no-referer', source: 'sina-hq', purpose: '负面对照：新浪无 Referer（预期 403）', fixture: false,
    url: `https://hq.sinajs.cn/list=sh588000`,
    headers: { 'User-Agent': UA },
    parse: undefined,
    verify: undefined
  },
  // ===== 基金类 =====
  {
    id: 'fundgz-estimate', source: 'fundeastmoney', purpose: '基金实时估值（样本用场外基金 110022）', fixture: true,
    url: 'https://fundgz.1234567.com.cn/js/110022.js',
    parse: t => { const m = t.match(/jsonpgz\((.*)\)/); return m ? JSON.parse(m[1]) : { raw: t.slice(0, 200) } },
    verify: d => (d?.gsz ? `估值 ${d.gsz}（${d.gszzl}%）日期 ${d.gztime}` : '无估值字段')
  },
  {
    id: 'fund-lsjz', source: 'fundeastmoney-api', purpose: '基金历史净值（f10/lsjz）', fixture: true,
    url: 'https://api.fund.eastmoney.com/f10/lsjz?fundCode=110022&pageIndex=1&pageSize=5',
    headers: { 'User-Agent': UA, Referer: 'http://fundf10.eastmoney.com/jjjz_110022.html' },
    parse: t => JSON.parse(t),
    verify: d => (d?.Data?.LSJZList?.length >= 1 ? `净值 ${d.Data.LSJZList[0].FSRQ}: ${d.Data.LSJZList[0].DWJZ}` : '列表为空')
  },
  // ===== 利率类（3 候选） =====
  {
    id: 'chinabond-10y', source: 'chinabond', purpose: '利率锚：中债收益率曲线（官方）', fixture: true,
    url: 'https://yield.chinabond.com.cn/cbweb-mnu/yc/searchZjryc?xyzSelect=txy&workTimes=2026-11-06&dCode=0&qxlx=0&qxll=0,&yqqxN=N&yqqxK=N&ycDef=0,0,0,0,0,0,0&wrjcyjg=S&yqqxZ=N&locale=zh_CN',
    parse: t => { try { return JSON.parse(t) } catch { return { raw: t.slice(0, 300) } } },
    verify: d => (d && !d.raw ? '返回曲线数据（字段待接入时细析）' : '非 JSON（页面型/防护），需换端点')
  },
  {
    id: 'em-cn10y-a', source: 'eastmoney-尝试1', purpose: '利率备选：EM secid=100.CN10Y', fixture: true,
    url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=100.CN10Y&invt=2&fltt=2&fields=f43,f57,f58,f60,f170',
    parse: t => JSON.parse(t),
    verify: d => (d?.data?.f43 !== undefined && d?.data?.f43 !== '-' ? `值 ${d.data.f43}（${d.data.f58}）` : '无数据（secid 不存在）')
  },
  {
    id: 'em-cn10y-b', source: 'eastmoney-尝试2', purpose: '利率备选：EM secid=171.CN10Y', fixture: true,
    url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=171.CN10Y&invt=2&fltt=2&fields=f43,f57,f58,f60,f170',
    parse: t => JSON.parse(t),
    verify: d => (d?.data?.f43 !== undefined && d?.data?.f43 !== '-' ? `值 ${d.data.f43}（${d.data.f58}）` : '无数据（secid 不存在）')
  },
  // ===== 新闻类 =====
  {
    id: 'cls-telegraph', source: 'cls', purpose: '科技向新闻主力：财联社电报（sign 算法）', fixture: true,
    url: (() => {
      const p = { app: 'CailianpressWeb', category: '', last_time: Math.floor(Date.now() / 1000), os: 'web', refresh_type: '1', rn: '20', sv: '7.8.3' }
      const qs = Object.keys(p).sort().map(k => `${k}=${p[k]}`).join('&')
      const sign = createHash('md5').update(createHash('sha1').update(qs).digest('hex')).digest('hex')
      return `https://www.cls.cn/nodeapi/telegraphList?${qs}&sign=${sign}`
    })(),
    parse: t => JSON.parse(t),
    verify: d => (d?.data?.roll_data?.length >= 1 ? `电报 ${d.data.roll_data.length} 条，首条：${(d.data.roll_data[0].title || d.data.roll_data[0].content || '').slice(0, 40)}` : '无 roll_data（sign 或端点不对）')
  },
  {
    id: 'wsc-lives', source: 'wallstreetcn', purpose: '债向新闻主力：华尔街见闻直播', fixture: true,
    url: 'https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=a-stock-channel&client=pc&limit=20',
    parse: t => JSON.parse(t),
    verify: d => (d?.data?.items?.length >= 1 ? `快讯 ${d.data.items.length} 条，首条：${(d.data.items[0].title || d.data.items[0].content_text || '').slice(0, 40)}` : '无 items')
  },
  {
    id: 'jin10-flash', source: 'jin10', purpose: '新闻兜底：金十快讯', fixture: true,
    url: `https://www.jin10.com/flash_newest.js?t=${Date.now()}`,
    parse: t => { const m = t.match(/=\s*(\[[\s\S]*\])/); return m ? JSON.parse(m[1]).slice(0, 5) : { raw: t.slice(0, 200) } },
    verify: d => (Array.isArray(d) && d.length >= 1 ? `快讯样例 ${d.length} 条（截取），首条 id=${d[0].id}` : '解析失败')
  },
  {
    id: 'sina-zhibo-7x24', source: 'sina-7x24', purpose: '新闻兜底：新浪财经 7×24', fixture: true,
    url: 'https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size=20&zhibo_id=152&tag_id=0&dire=f&dpc=1',
    parse: t => JSON.parse(t),
    verify: d => { const items = d?.result?.data?.feed?.list; return items?.length >= 1 ? `快讯 ${items.length} 条，首条：${(items[0].rich_text || '').slice(0, 40)}` : '无 feed 列表' }
  },
  {
    id: 'em-fastnews', source: 'eastmoney-快讯', purpose: '新闻兜底：东财 7×24 快讯', fixture: true,
    url: `https://np-listapi.eastmoney.com/comm/web/getFastNewsList?client=web&biz=web_724&fastColumn=102&sortEnd=&pageSize=20&req_trace=${Date.now()}`,
    parse: t => JSON.parse(t),
    verify: d => (d?.data?.fastNewsList?.length >= 1 ? `快讯 ${d.data.fastNewsList.length} 条` : '无 fastNewsList')
  },
  // ===== 指数官网 =====
  {
    id: 'csindex-search', source: 'csindex', purpose: '指数官网：中证红利低波指数检索', fixture: true,
    url: 'https://www.csindex.com.cn/csindex-home/index-list/query-index-item',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json', Referer: 'https://www.csindex.com.cn/' },
    method: 'POST',
    body: JSON.stringify({ searcher: { sortType: 1, pageNum: 1, pageSize: 10, indexRatioType: null, indexForm: null, indexBaseMarket: null, indexSeries: null, indexType: null, indexCustomType: null, ifWeightCapped: null, indexCompliance: null, ifTracked: null, ifEnhanced: null, searchInput: '红利低波' } }),
    parse: t => { try { return JSON.parse(t) } catch { return { raw: t.slice(0, 300) } } },
    verify: d => (d?.data?.total > 0 ? `命中 ${d.data.total} 条，首条：${d.data.list?.[0]?.indexCode} ${d.data.list?.[0]?.indexNameCnAll || d.data.list?.[0]?.indexNameCn}` : '无数据（接口或参数不对）')
  }
]

/** 并发度 3，礼貌探测 */
async function main() {
  console.log(`S0 探针开始：${probes.length} 项，并发 3，超时 ${TIMEOUT_MS}ms\n`)
  const queue = [...probes]
  const workers = Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const def = queue.shift()
      const rec = await probe(def)
      results.push(rec)
      console.log(`${rec.ok ? '✅' : '❌'} [${rec.id}] ${rec.source} — ${rec.ms}ms — ${rec.note}`)
    }
  })
  await Promise.all(workers)
  results.sort((a, b) => a.id.localeCompare(b.id))
  const pass = results.filter(r => r.ok).length
  writeFileSync(REPORT_PATH, JSON.stringify({ fetchedAt: new Date().toISOString(), total: results.length, pass, fail: results.length - pass, results }, null, 2), 'utf-8')
  console.log(`\n汇总：${pass}/${results.length} 通过。报告：${REPORT_PATH}；fixtures 见 ${FIXTURE_DIR}/`)
}
main()
