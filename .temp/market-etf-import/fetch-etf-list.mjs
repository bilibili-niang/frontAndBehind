/**
 * 拉取全市场 ETF 清单（eastmoney clist，按成交额降序），验证接口形态与容量。
 * 输出前 5 条样例 + 总数统计，落盘 etf-list.json 供导入脚本消费。
 * 运行：node fetch-etf-list.mjs [TOP_N]（默认 500）
 */
import { writeFileSync } from 'node:fs'

const TOP_N = Number(process.argv[2] || 500)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

// fs=b:MK0021,b:MK0022,b:MK0023,b:MK0024 = 基金板块的 ETF 分类（沪深全市场 ETF）
// fields: f12=代码 f14=名称 f2=最新价 f3=涨跌幅 f5=成交量 f6=成交额；单页上限 100，翻页取满 TOP_N
const list = []
const pageSize = 100
const pages = Math.ceil(TOP_N / pageSize)
for (let pn = 1; pn <= pages; pn++) {
  const url = `https://push2.eastmoney.com/api/qt/clist/get?pn=${pn}&pz=${pageSize}&po=1&np=1&fltt=2&invt=2&fid=f6&fs=b:MK0021,b:MK0022,b:MK0023,b:MK0024&fields=f12,f14,f2,f3,f5,f6`
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://quote.eastmoney.com/' }, signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`eastmoney clist HTTP ${res.status}（第 ${pn} 页）`)
  const body = await res.json()
  const diff = body?.data?.diff || []
  list.push(...diff)
  console.log(`第 ${pn} 页取回 ${diff.length} 条（累计 ${list.length}）`)
}
console.log('总匹配:', list.length >= TOP_N ? '≥' + TOP_N : list.length, '本次取回:', list.length)

// 代码形态转换：5/5 开头=sh，1 开头=sz（ETF 51x/56x/58x/50x=sh、15x/16x=sz）
const toPrefix = (code) => (['5', '6'].includes(code[0]) ? 'sh' : 'sz')
const items = list
  .filter(x => /^\d{6}$/.test(x.f12) && typeof x.f6 === 'number' && x.f6 > 0)
  .map(x => ({ code: x.f12, name: x.f14, turnover: x.f6, tencentCode: toPrefix(x.f12) + x.f12, sinaCode: toPrefix(x.f12) + x.f12, eastmoneySecid: (x.f12[0] === '5' || x.f12[0] === '6' ? '1.' : '0.') + x.f12 }))
console.log('有效标的:', items.length)
console.log('成交额区间:', (Math.min(...items.map(i => i.turnover)) / 1e8).toFixed(2), '亿 ~', (Math.max(...items.map(i => i.turnover)) / 1e8).toFixed(2), '亿')

writeFileSync(new URL('./etf-list.json', import.meta.url), JSON.stringify(items, null, 1))
console.log('已落盘 etf-list.json')
