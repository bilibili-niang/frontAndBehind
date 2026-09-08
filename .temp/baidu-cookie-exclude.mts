// 逐 cookie 排除：哪个 cookie 的存在触发 errno=2
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const url = 'https://pan.baidu.com/s/1wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`

// 收 cookie（同新代码，空值不入）
const jar = new Map<string,string>()
const collect = (r: Response) => {
  for (const sc of (r.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar.set(n, v); else jar.delete(n) }
  }
}
const r1 = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
collect(r1); await r1.text()
const r2 = await fetch(initUrl, { headers: { 'user-agent': UA, accept: 'text/html' } })
collect(r2); await r2.arrayBuffer()
console.log('jar:', [...jar.keys()].join(','))

const combos: Array<[string, Record<string,string>]> = [
  ['全带', Object.fromEntries(jar)],
  ['去csrfToken', Object.fromEntries([...jar].filter(([k]) => k !== 'csrfToken'))],
  ['去PANPSC类', Object.fromEntries([...jar].filter(([k]) => !k.startsWith('PANPSC')))],
  ['只带BAIDUID', { BAIDUID: jar.get('BAIDUID')! }],
  ['全不带', {}],
]
for (const [name, cookies] of combos) {
  const ck = Object.entries(cookies).map(([k,v]) => `${k}=${v}`).join('; ')
  const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
    body: `pwd=${code}`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log(`${name.padEnd(12)}: errno=${(v as any).errno} ${(v as any).randsk ? '有randsk' : ''}`)
  await new Promise(r => setTimeout(r, 2500))
}
