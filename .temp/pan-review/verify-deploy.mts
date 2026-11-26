const t = async (name, url, opts) => {
  const t0 = Date.now()
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), ...opts })
    const body = await r.text()
    return { name, status: r.status, ms: Date.now() - t0, len: body.length, body }
  } catch (e: any) {
    return { name, status: 0, ms: Date.now() - t0, len: 0, body: '', err: String(e?.cause?.code || e?.message).slice(0, 50) }
  }
}
const home = await t('home', 'https://www.fight4beauty.com/')
console.log('首页:', home.status, home.ms + 'ms', home.len + 'B', home.err || '')
if (home.body) {
  const srcs = [...home.body.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]).filter(s => s.includes('/assets/'))
  console.log('bundle 数:', srcs.length, srcs.slice(0, 3).map(s => s.split('/').pop()).join(', '))
  let found = false
  for (const s of srcs.slice(0, 12)) {
    const url = s.startsWith('http') ? s : 'https://www.fight4beauty.com' + s
    const b = await t('chunk', url)
    if (b.status === 200) {
      const has = b.body.includes('route-skeleton') || b.body.includes('RouteLoadingSkeleton') || b.body.includes('needRouteSkeleton')
      if (has) { console.log('✓ 新骨架代码已上线:', s.split('/').pop(), '(' + b.len + 'B)'); found = true; break }
    }
  }
  if (!found) console.log('✗ 前 12 个 bundle 未找到新骨架代码 → Vercel 可能仍在构建/未部署')
}
const api = await t('detail', 'https://api.fight4beauty.com/api/share/detail/deadbeef')
console.log('详情接口:', api.status, api.ms + 'ms', api.len + 'B', api.err || '')
const api2 = await t('detail2', 'https://api.fight4beauty.com/api/share/detail/deadbeef')
console.log('详情接口第2次:', api2.status, api2.ms + 'ms')
