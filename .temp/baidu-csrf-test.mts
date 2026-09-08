// 终审 9：verify 是否因带 csrfToken 触发会话绑定校验
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
const jar = new Map<string,string>()
const collect = (r: Response) => {
  for (const sc of (r.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar.set(n, v); else jar.delete(n) }
  }
}
const r1 = await fetch(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
collect(r1); await r1.text()
const r2 = await fetch(initUrl, { headers: { 'user-agent': UA, accept: 'text/html' } })
collect(r2); await r2.arrayBuffer()
console.log('jar:', [...jar.keys()].join(','))
const mk = (names: string[]) => [...jar.entries()].filter(([k]) => names.includes(k)).map(([k,v]) => `${k}=${v}`).join('; ')
const variants = [
  ['全带(csrf+BAIDUID)', ['csrfToken','BAIDUID','BAIDUID_BFESS']],
  ['只BAIDUID对        ', ['BAIDUID','BAIDUID_BFESS']],
  ['只csrfToken        ', ['csrfToken']],
]
for (const [name, keys] of variants) {
  const ck = mk(keys)
  const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
    body: 'pwd=6666',
  }).then(r => r.json())
  console.log(`${name}: errno=${(v as any).errno} ${(v as any).randsk ? '有randsk' : ''}`)
  await new Promise(r => setTimeout(r, 3000))
}
