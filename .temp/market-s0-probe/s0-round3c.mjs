#!/usr/bin/env node
/** S0 三轮-c：修正 await，验证 kline 对利率/指数的支持 */
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const FIXTURE_DIR = 'backend/.test/crossPlatformBackend/fixtures/market'

async function klineCheck(id, secid) {
  const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55,f56,f57&klt=101&fqt=1&end=20500101&lmt=2`
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })
    const d = JSON.parse(new TextDecoder('utf-8').decode(Buffer.from(await res.arrayBuffer())))
    const bars = d?.data?.klines || []
    const last = (bars[bars.length - 1] || '').split(',')
    if (res.ok && bars.length >= 1 && /^\d{4}-\d{2}-\d{2}$/.test(last[0] || '')) {
      mkdirSync(FIXTURE_DIR, { recursive: true })
      writeFileSync(path.join(FIXTURE_DIR, `${id}.json`), JSON.stringify({ meta: { url, fetchedAt: new Date().toISOString() }, body: d }, null, 2), 'utf-8')
      console.log(`✅ [${id}] ${d.data.name}（${d.data.code}）末根K线：${last[0]} 收=${last[2]}`)
    } else {
      console.log(`❌ [${id}] 无数据或无日期：${JSON.stringify(d).slice(0, 120)}`)
    }
  } catch (e) {
    console.log(`❌ [${id}] 异常：${e?.message}`)
  }
}
await klineCheck('em-kline-cn10y', '171.CN10Y')
await klineCheck('em-kline-h30269', '2.H30269')
console.log('三轮-c 完成')
