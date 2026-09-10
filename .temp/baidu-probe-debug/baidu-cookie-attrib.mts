// 归因：verify 是否因带第①步 jar cookie 而 errno=2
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
  `SELECT id, url, extractCode FROM share WHERE platform='BAIDU' AND deletedAt IS NULL AND linkStatus=1 AND extractCode IS NOT NULL ORDER BY linkCheckedAt DESC LIMIT 2`)
await conn.end()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
function cleanCode(raw: string | null) { return raw?.trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null }

for (const row of rows) {
  const surl = row.url.match(/\/s\/1?([A-Za-z0-9_-]+)/)?.[1]
  const code = cleanCode(row.extractCode)!
  console.log(`\n=== ${row.id.slice(0,8)} surl=${surl} 码=${code} ===`)

  // 步骤1：GET 分享页（会 302 到 init），收集 set-cookie
  const jar = new Map<string,string>()
  const r1 = await fetch(row.url, { headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'follow' })
  for (const sc of (r1.headers as any).getSetCookie?.() || []) {
    const [pair] = sc.split(';'); const eq = pair.indexOf('=')
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
  }
  await r1.text()
  console.log('步骤1 cookie:', [...jar.keys()].join(', ') || '(空)')

  // 步骤2A：带 jar cookie verify
  const cookieA = [...jar.entries()].map(([k,v]) => `${k}=${v}`).join('; ')
  const vA = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}`, ...(cookieA ? { cookie: cookieA } : {}) },
    body: `pwd=${code}`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log('2A 带cookie verify:', JSON.stringify(vA).slice(0, 100))

  await new Promise(r => setTimeout(r, 2500))

  // 步骤2B：不带 cookie verify（裸）
  const vB = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}` },
    body: `pwd=${code}`,
  }).then(r => r.json()).catch(e => ({ err: String(e) }))
  console.log('2B 裸 verify   :', JSON.stringify(vB).slice(0, 100))

  await new Promise(r => setTimeout(r, 2500))
}
