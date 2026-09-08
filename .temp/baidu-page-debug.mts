// 归因：第①步 GET 分享页后，什么条件误触发了 verify？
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
  `SELECT id, url, extractCode FROM share WHERE platform='BAIDU' AND deletedAt IS NULL AND linkStatus=1 ORDER BY linkCheckedAt DESC LIMIT 3`)
await conn.end()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
for (const row of rows) {
  const res = await fetch(row.url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' })
  const html = await res.text()
  const head = html.slice(0, 2000)
  console.log(`\n=== ${row.id.slice(0,8)} 码=${row.extractCode} ===`)
  console.log('finalUrl:', res.url.slice(0, 80), ' status:', res.status)
  console.log('命中 share/init?', /share\/init/.test(res.url + head), ' 命中 输入提取码?', /请输入提取码|输入提取码/.test(head))
  console.log('title:', html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.slice(0, 60))
  console.log('有 shareid?', /shareid:"([^"]+)"/.test(html), ' 有 share_uk?', /share_uk:"([^"]+)"/.test(html))
  await new Promise(r => setTimeout(r, 2000))
}
