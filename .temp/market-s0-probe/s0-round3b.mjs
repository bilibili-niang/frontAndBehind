#!/usr/bin/env node
/**
 * S0 三轮-b 补探：trade_date 替代方案验证 —— kline 接口对利率(171.CN10Y)/指数(2.H30269)的支持 + stock/get 带 ut 的 f86
 * 运行：node .temp/market-s0-probe/s0-round3b.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const FIXTURE_DIR = 'backend/.test/crossPlatformBackend/fixtures/market'

const kline = (id, secid) => ({
  id, fixture: true,
  url: `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55,f56,f57&klt=101&fqt=1&end=20500101&lmt=2`,
  verify: async () => {
    const res = await fetch(`https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55,f56,f57&klt=101&fqt=1&end=20500101&lmt=2`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })
    const d = JSON.parse(new TextDecoder('utf-8').decode(Buffer.from(await res.arrayBuffer())))
    const bars = d?.data?.klines || []
    const last = (bars[bars.length - 1] || '').split(',')
    if (res.ok && bars.length >= 1 && /^\d{4}-\d{2}-\d{2}$/.test(last[0])) {
      mkdirSync(FIXTURE_DIR, { recursive: true })
      writeFileSync(path.join(FIXTURE_DIR, `${id}.json`), JSON.stringify({ meta: { url: res.url, fetchedAt: new Date().toISOString() }, body: d }, null, 2), 'utf-8')
      return `✅ ${d.data.name}（${d.data.code}）末根K线：${last[0]} 收=${last[2]} 量=${last[5]} 额=${last[6]}`
    }
    return `❌ kline 无数据或无日期：${JSON.stringify(d).slice(0, 120)}`
  }
})

const stockUt = {
  id: 'em-quote-588000-ut', fixture: true,
  verify: async () => {
    const url = 'https://push2.eastmoney.com/api/qt/stock/get?secid=1.588000&ut=fa5fd1943c7b386f172d6893dbfba10b&invt=2&fltt=2&fields=f43,f57,f58,f86,f124,f170'
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })
    const d = JSON.parse(new TextDecoder('utf-8').decode(Buffer.from(await res.arrayBuffer())))
    const p = d?.data || {}
    const ts = Number(p.f124)
    if (p.f86 !== undefined || ts > 0) {
      mkdirSync(FIXTURE_DIR, { recursive: true })
      writeFileSync(path.join(FIXTURE_DIR, 'em-quote-588000-ut.json'), JSON.stringify({ meta: { url, fetchedAt: new Date().toISOString() }, body: d }, null, 2), 'utf-8')
      return `✅ f86=${p.f86} f124=${p.f124}${ts > 0 ? `（${new Date(ts * 1000).toISOString().slice(0, 10)}）` : ''}`
    }
    return `❌ 带 ut 仍无 f86/f124（stock/get 无日期字段，trade_date 走 kline）`
  }
}

console.log('S0 三轮-b：', (await kline('em-kline-cn10y', '171.CN10Y')).verify())
console.log('S0 三轮-b：', (await kline('em-kline-h30269', '2.H30269')).verify())
console.log('S0 三轮-b：', (await stockUt.verify()))
console.log('\n三轮-b 完成')
