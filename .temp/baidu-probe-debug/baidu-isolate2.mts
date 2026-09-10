// 终审 11：二分到底——只有 ts-run-check 的第①步用 requestWithTimeout
import { createRequire } from 'node:module'
import path from 'node:path'
const { requestWithTimeout, DESKTOP_UA } = await import('../../backend/apps/crossPlatformBackend/src/utils/httpFetch.ts')
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
const jar = new Map<string,string>()
const collect = (r: Response) => {
  for (const sc of (r.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar.set(n, v); else jar.delete(n) }
  }
}
// 第①步：requestWithTimeout（唯一与通过版的差异）
const r1 = await requestWithTimeout(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' }, 15000)
collect(r1); const h = await r1.text()
console.log('① requestWithTimeout 分享页: status=', r1.status, ' jar=', [...jar.keys()].join(','), ' 含提取码提示?', /请输入提取码/.test(h.slice(0, 2000)))
const r2 = await requestWithTimeout(initUrl, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' } }, 15000)
collect(r2); await r2.arrayBuffer()
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
console.log('② verify cookie =', ck.slice(0, 100))
const r3 = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': DESKTOP_UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
  body: 'pwd=6666',
}).then(r => r.json())
console.log('③ verify errno=', (r3 as any).errno, (r3 as any).randsk ? '有randsk' : '')
