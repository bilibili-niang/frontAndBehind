// 终审 10：二分复现——ts-run-check（errno=2）与 csrf-test（errno=0）代码逐行 diff
// ts-run-check 差异点：ts 导入 httpFetch.ts（DESKTOP_UA 来自模块）、r1 无 redirect:'follow'?? 检查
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
// 步骤1：裸 fetch（与 csrf-test 相同）
const r1 = await fetch(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
collect(r1); await r1.text()
// 步骤2：requestWithTimeout 的 init GET（ts-run-check 用这个）
const r2 = await requestWithTimeout(initUrl, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' } }, 15000)
collect(r2); await r2.arrayBuffer()
console.log('步骤2后 jar:', [...jar.keys()].join(','))
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
const r3 = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': DESKTOP_UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
  body: 'pwd=6666',
}).then(r => r.json())
console.log('verify errno=', (r3 as any).errno, (r3 as any).randsk ? '有randsk' : '')
