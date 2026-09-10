// 终审 7：tsx 编译后的 fetchImpl 引用问题？直接在 baiduProber 源文件上做最小变量注入测试
// ——检查 requestWithTimeout 转发后 headers 是否真的按预期发出（可能是 Request 对象重用问题）
import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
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
console.log('jar:', [...jar.keys()].join(','))
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
const r3 = await requestWithTimeout(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': DESKTOP_UA, 'content-type': 'application/x-www-form-urlencoded', ...(ck ? { cookie: ck } : {}) },
  referer: `https://pan.baidu.com/s/1${surl}`,
  body: `pwd=6666`,
}, 15000)
const j = await r3.json()
console.log('requestWithTimeout 版 verify: errno=', (j as any).errno, (j as any).randsk ? '有randsk' : '')
