// 终审 8：requestWithTimeout 与裸 fetch 的唯一剩余差异 = signal。同 cookie 同 body 对比
import { createRequire } from 'node:module'
import path from 'node:path'
const { requestWithTimeout, DESKTOP_UA } = await import('../../backend/apps/crossPlatformBackend/src/utils/httpFetch.ts')
const UA = DESKTOP_UA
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
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
const headers = { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', ...(ck ? { cookie: ck } : {}) }
const body = 'pwd=6666'
const url = `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`

// X: requestWithTimeout
const rx = await requestWithTimeout(url, { method: 'POST', headers, referer: `https://pan.baidu.com/s/1${surl}`, body }, 15000)
console.log('requestWithTimeout: errno=', (await rx.json() as any).errno)
await new Promise(r => setTimeout(r, 3000))
// Y: 裸 fetch 同 headers 同 body
const ry = await fetch(url, { method: 'POST', headers, referer: `https://pan.baidu.com/s/1${surl}`, body })
console.log('裸 fetch          : errno=', (await (ry.json() as any)).errno)
