// 终审 2：请求顺序/时序。新代码第①步先 GET 分享页(302 follow)，是否污染了会话？
// 复刻 A：先 GET 分享页(follow 302) → GET init → verify
// 复刻 B：直接 GET init → verify（不先摸分享页）
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const url = 'https://pan.baidu.com/s/1wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`

async function run(label: string, firstVisitSharePage: boolean) {
  const jar = new Map<string,string>()
  const collect = (r: Response) => {
    for (const sc of (r.headers as any).getSetCookie?.() || []) {
      const [pair] = sc.split(';'); const eq = pair.indexOf('=')
      if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar.set(n, v); else jar.delete(n) }
    }
  }
  if (firstVisitSharePage) {
    const r0 = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
    collect(r0); await r0.text()
  }
  const r2 = await fetch(initUrl, { headers: { 'user-agent': UA, accept: 'text/html' } })
  collect(r2); await r2.arrayBuffer()
  const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
  const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', referer: initUrl, ...(ck ? { cookie: ck } : {}) },
    body: `pwd=${code}&vcode=&vcode_str=`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log(`${firstVisitSharePage ? 'A 先摸分享页' : 'B 直接 init'}: errno=${(v as any).errno} ${(v as any).randsk ? '有randsk' : JSON.stringify(v).slice(0, 60)}`)
  await new Promise(r => setTimeout(r, 3000))
}
await run(true)   // 预期复现 errno=2？
await run(false)
await run(true)
