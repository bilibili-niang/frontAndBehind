// 终审 5：同一进程连续两个“分享探测会话”是否触发会话级风控（errno=2 只对新会话的第2+次出现）
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

async function fullFlow(round: number) {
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
  const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(ck ? { cookie: ck } : {}) },
    body: `pwd=${code}`,
  }).then(r => r.json())
  console.log(`round${round}: errno=${(v as any).errno}`)
  await sleep(3000)
}
// 连续 5 轮完整流程，看 errno 是否从某轮开始变 2（复现新代码必然失败模式）
for (let i = 1; i <= 5; i++) await fullFlow(i)
