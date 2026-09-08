// 只跑 A 分支：先 GET 分享页(follow) → init → verify，看是否复现 errno=2
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const url = 'https://pan.baidu.com/s/1wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'
const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
const jar = new Map<string,string>()
const collect = (r: Response) => {
  for (const sc of (r.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) { const n = pair.slice(0, eq).trim(); const v = pair.slice(eq + 1).trim(); if (v) jar.set(n, v); else jar.delete(n) }
  }
}
const r0 = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
collect(r0); const html0 = await r0.text()
console.log('① 分享页 finalUrl=', r0.url.slice(0, 70), ' cookies=', [...jar.keys()].join(','))
console.log('   html 含「请输入提取码」?', /请输入提取码|输入提取码/.test(html0.slice(0, 2000)))
const r2 = await fetch(initUrl, { headers: { 'user-agent': UA, accept: 'text/html' } })
collect(r2); await r2.arrayBuffer()
console.log('② init 后 cookies=', [...jar.keys()].join(','))
const ck = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', referer: initUrl, ...(ck ? { cookie: ck } : {}) },
  body: `pwd=${code}&vcode=&vcode_str=`,
}).then(r => r.json()).catch(e => ({ err: String(e) }))
console.log('③ verify:', JSON.stringify(v).slice(0, 80))
