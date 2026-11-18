/**
 * 历史回补深度探针（回答「过往金价如何收录」）
 * 对 AU9999/AUTD 测各 klt 档位在源端可回补的历史深度：
 * - klt=101 日线（beg=19900101 拉全历史）
 * - klt=60 小时线（全历史窗口，验证是否真只有 13 天）
 * - klt=5/15/30 分钟系中间档（是否有比 klt=1 更深的存量）
 * - klt=1 分钟线（对照，已知约 2 天）
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

async function probe(secid, klt, label, beg = '19900101') {
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}` +
    `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58` +
    `&klt=${klt}&fqt=1&beg=${beg}&end=20500101&lmt=100000`
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Referer: 'https://quote.eastmoney.com/' },
    })
    const json = await res.json()
    const kl = json?.data?.klines ?? []
    console.log(`[${label}] klt=${klt} bars=${kl.length}`)
    if (kl.length) {
      console.log(`  first: ${kl[0]}`)
      console.log(`  last : ${kl[kl.length - 1]}`)
    }
  } catch (e) {
    console.log(`[${label}] klt=${klt} ERR ${e.message}`)
  }
}

async function main() {
  await probe('118.AU9999', 101, 'day 全历史 AU9999')
  await probe('118.AUTD', 101, 'day 全历史 AUTD')
  await probe('118.AU9999', 60, 'hour 全历史窗口 AU9999')
  await probe('118.AU9999', 30, '30min AU9999', '20261101')
  await probe('118.AU9999', 15, '15min AU9999', '20261101')
  await probe('118.AU9999', 5, '5min AU9999', '20261101')
  await probe('118.AU9999', 1, '1min AU9999', '20261101')
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
