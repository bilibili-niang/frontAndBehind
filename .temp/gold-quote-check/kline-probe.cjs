/** 探测东财 push2his K 线接口是否支持上金所 m:118 品种（小时线/分钟线历史回补可行性） */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

async function probe(secid, klt, label) {
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}` +
    `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58` +
    `&klt=${klt}&fqt=1&beg=20261101&end=20261118&lmt=300`
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Referer: 'https://quote.eastmoney.com/' },
    })
    const json = await res.json()
    const kl = json?.data?.klines ?? []
    console.log(`[${label}] secid=${secid} klt=${klt} HTTP ${res.status} bars=${kl.length}`)
    if (kl.length) {
      console.log(`  first: ${kl[0]}`)
      console.log(`  last : ${kl[kl.length - 1]}`)
    } else {
      console.log(`  msg: ${json?.data?.name ?? 'no data'} / rc=${json?.rc}`)
    }
  } catch (e) {
    console.log(`[${label}] secid=${secid} klt=${klt} ERR ${e.message}`)
  }
}

async function main() {
  // 小时线 klt=60；分钟线 klt=1
  await probe('118.AU9999', 60, 'hourly AU9999')
  await probe('118.AUTD', 60, 'hourly AUTD')
  await probe('118.AU9999', 1, 'minute AU9999')
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
