const t = async (name, url) => {
  const t0 = Date.now()
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(8000) })
    console.log(name + ': HTTP ' + r.status + ' ' + (Date.now() - t0) + 'ms')
  } catch (e: any) {
    console.log(name + ': FAIL ' + String(e?.message || e).slice(0, 60) + ' ' + (Date.now() - t0) + 'ms')
  }
}
await t('pan.baidu.com', 'https://pan.baidu.com/s/18HhnMKHfR2xRqNc7rC21xw')
await t('www.baidu.com', 'https://www.baidu.com')
await t('aliyundrive', 'https://www.alipan.com/')
await t('qq.com(对照)', 'https://www.qq.com')
