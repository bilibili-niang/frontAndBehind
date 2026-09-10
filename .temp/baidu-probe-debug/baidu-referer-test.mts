// 终审 14（假设验证）：referer 位置（headers vs init 顶层）是唯一变量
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

// A: referer 在 RequestInit 顶层（预期 errno=2）
const va = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': DESKTOP_UA, 'content-type': 'application/x-www-form-urlencoded', ...(ck ? { cookie: ck } : {}) },
  referer: `https://pan.baidu.com/s/1${surl}`,
  body: 'pwd=6666',
}).then(r => r.json())
console.log('A referer=init顶层:', 'errno=', (va as any).errno, (va as any).randsk ? '有randsk' : '')
await new Promise(r => setTimeout(r, 3000))

// B: referer 在 headers 里（预期 errno=0）
const vb = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': DESKTOP_UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
  body: 'pwd=6666',
}).then(r => r.json())
console.log('B referer=headers :', 'errno=', (vb as any).errno, (vb as any).randsk ? '有randsk' : '')
