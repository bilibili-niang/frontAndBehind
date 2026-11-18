/**
 * 免费/低价源「小时级历史深度」探针（回答：接入日前的现货小时线如何收录）
 * 已知东财 push2his 现货 118.* 小时线仅约 13 天，本脚本横向探测其他免费源的深度：
 * - 腾讯 ifzq mkline：sgex 现货猜测码 + nf_AU0 沪金期货
 * - 东财 push2his：113.aum 黄金期货主力连续小时线
 * - 新浪 InnerFuturesNewService：AU0 小时线；gds_AUTD 现货实时验品类
 * 各源打印 bars 数与首尾 bar，深度结论人工判读（输出供 .docs 决策引用）。
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

function cut(text, n) {
  return text.length > n ? text.slice(0, n) + '…' : text
}

async function tryFetch(label, url, referer) {
  const started = Date.now()
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Referer: referer || 'https://finance.sina.com.cn/' },
      signal: AbortSignal.timeout(20000),
    })
    const text = await res.text()
    console.log(`[${label}] HTTP ${res.status} len=${text.length} ${Date.now() - started}ms`)
    return text
  } catch (e) {
    console.log(`[${label}] ERR ${e.message} (${Date.now() - started}ms)`)
    return null
  }
}

/** 腾讯 mkline：JSON data.<code>.m60 数组 [YYYYMMDDHHmm, open, close, high, low, volume, ...] */
async function tencentMkline(label, param) {
  const url = `https://web.ifzq.gtimg.cn/appstock/app/kline/mkline?param=${param},,2000&_var=m60_today`
  const text = await tryFetch(label, url, 'https://gu.qq.com/')
  if (!text) return
  try {
    const json = JSON.parse(text.replace(/^_var=/, '').replace(/;$/, ''))
    const code = param.split(',')[0]
    const key = Object.keys(json.data?.[code] || {}).find(k => k.startsWith('m'))
    const bars = key ? json.data[code][key] : []
    console.log(`  [${label}] bars=${bars.length}`)
    if (bars.length) {
      console.log(`  first: ${JSON.stringify(bars[0])}`)
      console.log(`  last : ${JSON.stringify(bars[bars.length - 1])}`)
    } else {
      console.log(`  raw: ${cut(text, 200)}`)
    }
  } catch (e) {
    console.log(`  [${label}] parse ERR ${e.message}; raw: ${cut(text, 200)}`)
  }
}

/** 东财 push2his（期货 113 市场） */
async function emKline(label, secid, klt) {
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}` +
    `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58` +
    `&klt=${klt}&fqt=1&beg=19900101&end=20500101&lmt=100000`
  const text = await tryFetch(label, url, 'https://quote.eastmoney.com/')
  if (!text) return
  try {
    const json = JSON.parse(text)
    const kl = json?.data?.klines ?? []
    console.log(`  [${label}] name=${json?.data?.name} bars=${kl.length}`)
    if (kl.length) {
      console.log(`  first: ${kl[0]}`)
      console.log(`  last : ${kl[kl.length - 1]}`)
    }
  } catch (e) {
    console.log(`  [${label}] parse ERR ${e.message}`)
  }
}

/** 新浪 InnerFuturesNewService：`var _t=` 后的 JSON 数组（前缀有反爬注释头） */
async function sinaFuturesMinLine(label, symbol, type) {
  const url =
    `https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_t=/InnerFuturesNewService.getFewMinLine` +
    `?symbol=${symbol}&type=${type}&_=1700000000000`
  const text = await tryFetch(label, url)
  if (!text) return
  try {
    const idx = text.indexOf('_t=(')
    const inner = idx >= 0 ? text.slice(idx + '_t=('.length).replace(/\)\s*;?\s*$/, '') : text
    const arr = JSON.parse(inner)
    const bars = Array.isArray(arr) ? arr : []
    console.log(`  [${label}] bars=${bars.length}`)
    if (bars.length) {
      console.log(`  first: ${JSON.stringify(bars[0])}`)
      console.log(`  last : ${JSON.stringify(bars[bars.length - 1])}`)
    }
  } catch (e) {
    console.log(`  [${label}] parse ERR ${e.message}; raw: ${cut(text, 200)}`)
  }
}

/** 新浪 hq 实时（仅验品类是否存在） */
async function sinaHq(label, list) {
  const url = `https://hq.sinajs.cn/list=${list}`
  const text = await tryFetch(label, url)
  if (text) console.log(`  [${label}] raw: ${cut(text.trim(), 220)}`)
}

async function main() {
  console.log('== 新浪 InnerFuturesNewService（沪金 AU0，重点测深度）==')
  await sinaFuturesMinLine('sina AU0 t=60', 'AU0', '60')
  await sinaFuturesMinLine('sina AU0 t=5', 'AU0', '5')

  console.log('\n== 东财 push2his 期货主力连续 ==')
  await emKline('em 113.aum klt=60', '113.aum', 60)

  console.log('\n== 腾讯 ifzq（直连被墙，公司网络实测不通，保留结论）==')
  await tencentMkline('tx nf_AU0 m60', 'nf_AU0,m60')

  console.log('\n== 新浪 hq 品类验证（实时，上金所现货确实存在 gds_ 系）==')
  await sinaHq('sina gds_AUTD', 'gds_AUTD')

  // 重点发现：新浪 AU0 小时线 1023 根（2026-06-22 起，约 5 个月深于东财现货 13 天）。
  // getFewMinLine 的 type 可能不止 60/5——补测 15/30 与更长 type（如 240/日级）确认是否有参数档位差异。
  console.log('\n== 新浪 AU0 其他 type 档位探测 ==')
  await sinaFuturesMinLine('sina AU0 t=15', 'AU0', '15')
  await sinaFuturesMinLine('sina AU0 t=30', 'AU0', '30')
  await sinaFuturesMinLine('sina AU0 t=240', 'AU0', '240')

  // 上金所现货 InnerFuturesNewService 不认（空注释头）——新浪期货 K 线只覆盖期货。
  // 补测：新浪 GlobalFuturesService 日级 + 中金所风格 dayKline 端点，验证期货日级深度（对照东财现货日线）。
  console.log('\n== 新浪期货日级（getDailyKLine 端点，验证期货历史深度上限）==')
  const dayGuesses = [
    ['sina AU0 daily', 'https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_t=/InnerFuturesNewService.getDailyKLine?symbol=AU0'],
  ]
  for (const [label, url] of dayGuesses) {
    const text = await tryFetch(label, url)
    if (text) {
      const idx = text.indexOf('_t=(')
      const inner = idx >= 0 ? text.slice(idx + '_t=('.length).replace(/\)\s*;?\s*$/, '') : text
      try {
        const arr = JSON.parse(inner)
        console.log(`  [${label}] bars=${Array.isArray(arr) ? arr.length : '?'}`)
        if (Array.isArray(arr) && arr.length) {
          console.log(`  first: ${JSON.stringify(arr[0])}`)
          console.log(`  last : ${JSON.stringify(arr[arr.length - 1])}`)
        }
      } catch {
        console.log(`  [${label}] raw: ${cut(text.trim(), 160)}`)
      }
    }
  }

  // 新浪小时级 type 参数实测上限 240（4 小时线，2025-08 起约 15 个月）。
  // 结论行：现货小时史免费源全灭（腾讯被墙/新浪 gds 只有实时/东财现货 13 天）；
  // 唯一「小时级历史」可得的免费品类是期货（新浪 AU0 t=60，约 5 个月 1023 根）。
  console.log('\n== 探测完毕（结论见上方各档 first/last）==')
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
