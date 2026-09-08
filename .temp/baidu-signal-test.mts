// 终审 3：AbortController.signal 是否是 errno=2 触发源
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`

async function attempt(label: string, useSignal: boolean, useInitFirst: boolean) {
  const jar = new Map<string,string>()
  const collect = (r: Response) => {
    for (const sc of (r.headers as any).getSetCookie?.() || []) {
      const [pair] = sc.split(';'); const eq = pair.indexOf('=')
      if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar.set(n, v); else jar.delete(n) }
    }
  }
  if (useInitFirst) {
    const r = await fetch(initUrl, useSignal ? { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(15000) } : { headers: { 'user-agent': UA, accept: 'text/html' } })
    collect(r); await r.arrayBuffer()
  }
  const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
  const init: RequestInit = {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
    body: `pwd=${code}`,
  }
  if (useSignal) { const c = new AbortController(); init.signal = c.signal; setTimeout(() => c.abort(), 15000) }
  const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, init).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log(`${label}: errno=${(v as any).errno} ${(v as any).randsk ? '有randsk' : JSON.stringify(v).slice(0, 60)}`)
  await new Promise(r => setTimeout(r, 3000))
}
await attempt('A signal+init前置', true, true)
await attempt('B 无signal+init前置', false, true)
await attempt('C signal+无init前置', true, false)
