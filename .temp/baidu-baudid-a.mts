// BAIDUID 值差异对比：新代码 jar 里的 BAIDUID vs 裸请求收到的
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'

// 复刻新代码第①步：GET 分享页 redirect follow
const r1 = await fetch(`https://pan.baidu.com/s/1${surl}`, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
console.log('第①步 set-cookie 原始列表:')
for (const sc of (r1.headers as any).getSetCookie?.() || []) console.log('  ', sc.slice(0, 100))
await r1.text()
