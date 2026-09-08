// 单变量归因：新代码 verify 组合（charset=UTF-8 + vcode body + init referer + 带 jar cookie）
// 逐个开关切换，找出触发 errno=2 的变量
import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
const mysql = req('mysql2/promise')
const dotenv = req('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env') })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
})
const [rows]: any[] = await conn.query(
  `SELECT id, url, extractCode FROM share WHERE platform='BAIDU' AND (id LIKE '48082e65%' OR id LIKE '282236bb%')`)
await conn.end()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
function cleanCode(raw: string | null) { return raw?.trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null }

for (const row of rows) {
  const surl = row.url.match(/\/s\/1?([A-Za-z0-9_-]+)/)?.[1]
  const code = cleanCode(row.extractCode)!
  console.log(`\n=== ${row.id.slice(0,8)} 码=${code} ===`)
  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`

  // 完整复刻新代码：GET init 收 cookie
  const jar = new Map<string,string>()
  const r0 = await fetch(initUrl, { headers: { 'user-agent': UA, accept: 'text/html' } })
  for (const sc of (r0.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
  }
  await r0.arrayBuffer()
  const cookie = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
  console.log('jar:', [...jar.keys()].join(','))

  const combos = [
    { name: 'C1 新代码全组合', ct: 'application/x-www-form-urlencoded; charset=UTF-8', body: `pwd=${code}&vcode=&vcode_str=`, referer: initUrl, withCookie: true },
    { name: 'C2 去charset    ', ct: 'application/x-www-form-urlencoded', body: `pwd=${code}&vcode=&vcode_str=`, referer: initUrl, withCookie: true },
    { name: 'C3 去vcode body ', ct: 'application/x-www-form-urlencoded', body: `pwd=${code}`, referer: initUrl, withCookie: true },
    { name: 'C4 换分享页ref  ', ct: 'application/x-www-form-urlencoded', body: `pwd=${code}`, referer: `https://pan.baidu.com/s/1${surl}`, withCookie: true },
    { name: 'C5 C4且不带cookie', ct: 'application/x-www-form-urlencoded', body: `pwd=${code}`, referer: `https://pan.baidu.com/s/1${surl}`, withCookie: false },
  ]
  for (const c of combos) {
    const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`, {
      method: 'POST',
      headers: { 'user-agent': UA, 'content-type': c.ct, referer: c.referer, ...(c.withCookie && cookie ? { cookie } : {}) },
      body: c.body,
    }).then(r => r.json()).catch(e => ({ err: String(e) }))
    const short = JSON.stringify(v)
    console.log(`  ${c.name}: errno=${(v as any).errno} ${short.includes('randsk') ? '有randsk' : short.slice(0, 60)}`)
    await new Promise(r => setTimeout(r, 2500))
  }
}
