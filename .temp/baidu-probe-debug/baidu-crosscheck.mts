// 交叉验证：本轮 errno=2 的 6 条链接，用旧版简参逻辑独立探测，判断是链接真失效还是新代码 bug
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
// 本轮抽样里 errno=2 的 6 条 id
const ids = ['19f4c1bf','bbd575bb','44f6a1ff','833c65e9','cd5be767','eb4495ee','5765ef7b','670011a2']
const [rows]: any[] = await conn.query(
  `SELECT id, url, extractCode, linkCheckedAt, linkCheckReason FROM share WHERE platform='BAIDU' AND (id LIKE '19f4c1bf%' OR id LIKE 'bbd575bb%' OR id LIKE '44f6a1ff%' OR id LIKE '833c65e9%' OR id LIKE 'cd5be767%' OR id LIKE 'eb4495ee%' OR id LIKE '5765ef7b%' OR id LIKE '670011a2%')`)
await conn.end()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
function cleanCode(raw: string | null) { return raw?.trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null }

for (const row of rows) {
  const surl = row.url.match(/\/s\/1?([A-Za-z0-9_-]+)/)?.[1]
  const code = cleanCode(row.extractCode)
  console.log(`\n=== ${row.id.slice(0,8)} 码=${code} 上次检查=${row.linkCheckedAt?.toISOString?.().slice(0,16)} ===`)
  console.log('  上次原因:', String(row.linkCheckReason).slice(0, 70))

  if (!code) { console.log('  (无码，跳过 verify)'); continue }
  // 旧版简参 verify
  const v = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}` },
    body: `pwd=${code}`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log('  旧版简参 verify:', JSON.stringify(v).slice(0, 90))
  await new Promise(r => setTimeout(r, 2500))
}
