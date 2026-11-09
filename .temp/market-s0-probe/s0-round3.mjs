#!/usr/bin/env node
/**
 * S0 三轮补探（评审驱动）：命中基准指数 1.000688 + 交易日字段 f86/f124 验证
 * 运行：node .temp/market-s0-probe/s0-round3.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const FIXTURE_DIR = 'backend/.test/crossPlatformBackend/fixtures/market'

const probe = async (def) => {
  const started = Date.now()
  try {
    const res = await fetch(def.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })
    const text = new TextDecoder('utf-8').decode(Buffer.from(await res.arrayBuffer()))
    const d = JSON.parse(text)
    const p = d?.data || {}
    const note = def.verify(p)
    if (def.fixture && note.ok) {
      mkdirSync(FIXTURE_DIR, { recursive: true })
      writeFileSync(path.join(FIXTURE_DIR, `${def.id}.json`), JSON.stringify({ meta: { url: def.url, fetchedAt: new Date().toISOString() }, body: d }, null, 2), 'utf-8')
    }
    console.log(`${note.ok ? '✅' : '❌'} [${def.id}] ${Date.now() - started}ms — ${note.msg}`)
    return note.ok
  } catch (e) {
    console.log(`❌ [${def.id}] 异常：${e?.message}`)
    return false
  }
}

const probes = [
  {
    id: 'em-index-000688', fixture: true,
    url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=1.000688&invt=2&fltt=2&fields=f43,f57,f58,f60,f170',
    verify: p => (p?.f43 ? { ok: true, msg: `科创50指数 ${p.f58} = ${p.f43}（涨跌 ${p.f170}%）` } : { ok: false, msg: '无数据' })
  },
  {
    id: 'em-quote-588000-datef', fixture: true,
    url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=1.588000&invt=2&fltt=2&fields=f43,f57,f58,f86,f124,f170',
    verify: p => {
      const ts = Number(p?.f124)
      const d = ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 16) : '无'
      return p?.f86 !== undefined && ts > 0
        ? { ok: true, msg: `f86(行情时间)=${p.f86}，f124(unix)=${p.f124} → ${d.replace('T', ' ')}（UTC）；trade_date 可取` }
        : { ok: false, msg: 'f86/f124 缺失' }
    }
  },
  {
    id: 'em-cn10y-datef', fixture: true,
    url: 'https://push2.eastmoney.com/api/qt/stock/get?secid=171.CN10Y&invt=2&fltt=2&fields=f43,f57,f58,f86,f124',
    verify: p => {
      const ts = Number(p?.f124)
      const d = ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 10) : '无'
      return ts > 0 ? { ok: true, msg: `CN10Y=${p.f43}，f124 → ${d}（UTC 日期）` } : { ok: false, msg: 'f124 缺失' }
    }
  }
]

for (const p of probes) await probe(p)
console.log('\n三轮补探完成（3 项）')
