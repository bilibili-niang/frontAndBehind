// 终审 12：唯一剩差 = verify 的发起者。requestWithTimeout 发 verify（必现 errno=2）？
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
const r1 = await requestWithTimeout(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' }, 15000)
collect(r1); await r1.text()
const r2 = await requestWithTimeout(initUrl, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' } }, 15000)
collect(r2); await r2.arrayBuffer()
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
// verify 也用 requestWithTimeout 发（ts-run-check 形态）
const r3 = await requestWithTimeout(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': DESKTOP_UA, 'content-type': 'application/x-www-form-urlencoded', ...(ck ? { cookie: ck } : {}) },
  referer: `https://pan.baidu.com/s/1${surl}`,
  body: 'pwd=6666',
}, 15000)
const j = await r3.json()
console.log('verify(requestWithTimeout 发): errno=', (j as any).errno, (j as any).randsk ? '有randsk' : '')
