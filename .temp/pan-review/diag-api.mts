import dns from 'node:dns'
async function once(label: string, url: string) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) })
    console.log(label + ': HTTP ' + r.status + ' (' + (r.headers.get('server') || '') + ')')
  } catch (e: any) {
    console.log(label + ': FAIL ' + String(e?.cause?.code || e?.message).slice(0, 60))
  }
}
for (let i = 1; i <= 3; i++) {
  await new Promise<void>((res) => dns.resolve4('api.fight4beauty.com', (e, a) => {
    console.log('DNS#' + i + ': ' + (e ? 'FAIL ' + e.code : (a || []).join(', ')))
    res()
  }))
  await once('站点#' + i, 'https://api.fight4beauty.com/api/user/login')
  await new Promise(r => setTimeout(r, 3000))
}
