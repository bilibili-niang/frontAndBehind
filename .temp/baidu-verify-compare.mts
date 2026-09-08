// 归因：同一条链接，旧版简参 verify vs 新版全参 verify，定位 errno=2 根因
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
  `SELECT id, url, extractCode FROM share WHERE platform='BAIDU' AND deletedAt IS NULL AND linkStatus=1 AND extractCode IS NOT NULL ORDER BY linkCheckedAt DESC LIMIT 3`)
await conn.end()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
function cleanCode(raw: string | null) { return raw?.trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null }

for (const row of rows) {
  const surl = row.url.match(/\/s\/1?([A-Za-z0-9_-]+)/)?.[1]
  const code = cleanCode(row.extractCode)
  console.log(`\n=== ${row.id.slice(0,8)} surl=${surl} 码=${code} ===`)

  // 形态 A：旧版简参（09-07 之前实装，当时能拿 randsk）
  const a = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}` },
    body: `pwd=${encodeURIComponent(code!)}`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log('A 简参:', JSON.stringify(a).slice(0, 120))

  // 形态 B：新版全参（demo step1，带 channel/web/app_id/clienttype + vcode）
  const b = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', referer: `https://pan.baidu.com/share/init?surl=${surl}` },
    body: `pwd=${encodeURIComponent(code!)}&vcode=&vcode_str=`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log('B 全参:', JSON.stringify(b).slice(0, 120))

  await new Promise(r => setTimeout(r, 2000))
}
