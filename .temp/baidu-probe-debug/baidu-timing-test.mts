// 终审 4：请求节奏。新代码三连发（无间隔），裸脚本每步 2s+ —— 差异只在节奏？
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// 复刻新代码节奏：三连发零间隔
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
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
const v1 = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
  body: `pwd=${code}`,
}).then(r => r.json())
console.log('三连发(间隔~0ms): errno=', (v1 as any).errno)

await sleep(5000)
// 复刻新代码节奏但每步加 1s
const jar2 = new Map<string,string>()
const collect2 = (r: Response) => {
  for (const sc of (r.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar2.set(n, v); else jar2.delete(n) }
  }
}
const r3 = await fetch(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
collect2(r3); await r3.text()
await sleep(1000)
const r4 = await fetch(initUrl, { headers: { 'user-agent': UA, accept: 'text/html' } })
collect2(r4); await r4.arrayBuffer()
await sleep(1000)
const ck2 = [...jar2.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
const v2 = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck2 ? { cookie: ck2 } : {}) },
  body: `pwd=${code}`,
}).then(r => r.json())
console.log('每步间隔1s    : errno=', (v2 as any).errno, (v2 as any).randsk ? '有randsk' : '')
