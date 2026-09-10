// 终审 13：唯一差异 = signal。裸 fetch + AbortSignal 发 verify
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
const jar = new Map<string,string>()
const collect = (r: Response) => {
  for (const sc of (r.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar.set(n, v); else jar.delete(n) }
  }
}
const r1 = await fetch(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
collect(r1); await r1.text()
const r2 = await fetch(initUrl, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' } })
collect(r2); await r2.arrayBuffer()
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
const base = {
  method: 'POST',
  headers: { 'user-agent': DESKTOP_UA, 'content-type': 'application/x-www-form-urlencoded', ...(ck ? { cookie: ck } : {}) },
  referer: `https://pan.baidu.com/s/1${surl}`,
  body: 'pwd=6666',
}
// X: 无 signal
const vx = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, { ...base })
console.log("X 无signal : errno=", (await vx.json() as any).errno)
await new Promise(r => setTimeout(r, 3000))
// Y: 带 AbortSignal.timeout
const vy = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, { ...base, signal: AbortSignal.timeout(15000) })
console.log('Y signal   : errno=', (await vy.json() as any).errno)
