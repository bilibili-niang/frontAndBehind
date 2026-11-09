#!/usr/bin/env node
/**
 * S0 二轮补探：针对一轮失败项的替代端点/参数候选
 * 运行：node .temp/market-s0-probe/s0-round2.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const FIXTURE_DIR = 'backend/.test/crossPlatformBackend/fixtures/market'
const results = []

async function probe(def) {
  const started = Date.now()
  const rec = { id: def.id, ok: false, ms: 0, status: 0, note: '' }
  try {
    const res = await fetch(def.url, {
      method: def.method || 'GET',
      headers: def.headers || { 'User-Agent': UA },
      body: def.body,
      signal: AbortSignal.timeout(12000)
    })
    rec.status = res.status
    rec.ms = Date.now() - started
    const text = new TextDecoder('utf-8').decode(Buffer.from(await res.arrayBuffer()))
    if (!res.ok) { rec.note = `HTTP ${res.status}`; return rec }
    const parsed = def.parse ? def.parse(text) : { raw: text.slice(0, 300) }
    rec.note = def.verify ? (def.verify(parsed) || 'ok') : 'ok'
    rec.ok = true
    if (def.fixture) {
      mkdirSync(FIXTURE_DIR, { recursive: true })
      writeFileSync(path.join(FIXTURE_DIR, `${def.id}.json`), JSON.stringify({ meta: { url: def.url, fetchedAt: new Date().toISOString() }, body: parsed }, null, 2), 'utf-8')
      rec.fixture = `${FIXTURE_DIR}/${def.id}.json`
    }
  } catch (e) {
    rec.ms = Date.now() - started
    rec.note = `异常：${e?.name === 'TimeoutError' ? '超时' : e?.cause?.code || e?.message}`
  }
  return rec
}

const emRate = (id, secid) => ({
  id, fixture: true,
  url: `https://push2.eastmoney.com/api/qt/stock/get?secid=${secid}&invt=2&fltt=2&fields=f43,f57,f58,f60,f170`,
  parse: t => JSON.parse(t),
  verify: d => (d?.data?.f43 !== undefined && d?.data?.f43 !== '-' ? `值 ${d.data.f43}（${d.data.f58}）` : '无数据')
})

const clsSign = (pathname, extra) => {
  const p = { app: 'CailianpressWeb', category: '', last_time: Math.floor(Date.now() / 1000), os: 'web', refresh_type: '1', rn: '20', sv: '7.8.3', ...extra }
  const qs = Object.keys(p).sort().map(k => `${k}=${p[k]}`).join('&')
  const sign = createHash('md5').update(createHash('sha1').update(qs).digest('hex')).digest('hex')
  return `https://www.cls.cn${pathname}?${qs}&sign=${sign}`
}
const clsParse = t => JSON.parse(t)
const clsVerify = d => {
  const items = d?.data?.roll_data || d?.data?.list || d?.data
  return Array.isArray(items) && items.length >= 1
    ? `电报 ${items.length} 条，首条：${(items[0].title || items[0].content || '').slice(0, 50)}`
    : `结构不符：${JSON.stringify(d).slice(0, 120)}`
}

const probes = [
  // EM 利率族补全
  emRate('em-cn1y', '171.CN1Y'),
  emRate('em-cn5y', '171.CN5Y'),
  emRate('em-cn30y', '171.CN30Y'),
  emRate('em-us10y', '171.US10Y'),
  // 财联社备选端点
  { id: 'cls-update-telegraph', fixture: true, url: clsSign('/nodeapi/updateTelegraphList'), parse: clsParse, verify: clsVerify },
  { id: 'cls-v1-roll', fixture: true, url: clsSign('/v1/roll/get_roll_list'), parse: clsParse, verify: clsVerify },
  { id: 'cls-v3-telegraph', fixture: true, url: clsSign('/api/telegraph/list'), parse: clsParse, verify: clsVerify },
  // 指数 secid 候选（红利低波指数在东财的代码探测）
  { id: 'em-index-h30269', fixture: true, url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=2.H30269&invt=2&fltt=2&fields=f43,f57,f58,f170', parse: t => JSON.parse(t), verify: d => (d?.data?.f43 ? `值 ${d.data.f43}（${d.data.f58}）` : '无数据') },
  { id: 'em-index-930955', fixture: true, url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=2.930955&invt=2&fltt=2&fields=f43,f57,f58,f170', parse: t => JSON.parse(t), verify: d => (d?.data?.f43 ? `值 ${d.data.f43}（${d.data.f58}）` : '无数据') },
  { id: 'em-index-000922', fixture: true, url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=1.000922&invt=2&fltt=2&fields=f43,f57,f58,f170', parse: t => JSON.parse(t), verify: d => (d?.data?.f43 ? `值 ${d.data.f43}（${d.data.f58}）` : '无数据') },
  // 中证指数官网检索（另一参数形态）
  {
    id: 'csindex-alt', fixture: true,
    url: 'https://www.csindex.com.cn/csindex-home/index-list/query-index-item',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json;charset=UTF-8', Referer: 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=930955' },
    method: 'POST',
    body: JSON.stringify({ sortType: 1, pageNum: 1, pageSize: 10, indexRatioType: null, indexForm: null, indexBaseMarket: null, indexSeries: null, indexType: null, indexCustomType: null, ifWeightCapped: null, indexCompliance: null, ifTracked: null, ifEnhanced: null, searchInput: '红利低波' }),
    parse: t => { try { return JSON.parse(t) } catch { return { raw: t.slice(0, 150) } } },
    verify: d => (d?.data?.total > 0 ? `命中 ${d.data.total}` : `结构不符：${JSON.stringify(d).slice(0, 100)}`)
  }
]

async function main() {
  console.log(`S0 二轮补探：${probes.length} 项\n`)
  const queue = [...probes]
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const rec = await probe(queue.shift())
      results.push(rec)
      console.log(`${rec.ok ? '✅' : '❌'} [${rec.id}] ${rec.ms}ms — ${rec.note}`)
    }
  }))
  results.sort((a, b) => a.id.localeCompare(b.id))
  const pass = results.filter(r => r.ok).length
  writeFileSync('.temp/market-s0-probe/probe-report-round2.json', JSON.stringify({ fetchedAt: new Date().toISOString(), total: results.length, pass, results }, null, 2), 'utf-8')
  console.log(`\n二轮汇总：${pass}/${results.length}`)
}
main()
