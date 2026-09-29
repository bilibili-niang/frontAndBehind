/** 115 verify 提码快测（3 条带码样例）：拿 receive_code + 活分享文件列表结构，只读 GET */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [rows] = await conn.query(`SELECT url, extractCode, title FROM share WHERE deletedAt IS NULL AND platform='PAN_115' AND extractCode IS NOT NULL AND extractCode != '' ORDER BY id DESC LIMIT 6`)
await conn.end()
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const shareCodeOf = (u: string) => u.match(/\/s\/([a-z0-9]+)/i)?.[1] ?? ''
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
let shown = 0
for (const r of rows as any[]) {
  const code = shareCodeOf(r.url)
  const pwd = String(r.extractCode).trim()
  if (!code || !pwd) continue
  process.stdout.write(`[${String(r.title).slice(0, 18)} ${code} pwd=${pwd}] `)
  try {
    const v: any = await (await fetch(`https://webapi.115.com/share/verify?share_code=${code}&password=${encodeURIComponent(pwd)}`, { headers: { 'User-Agent': UA, Referer: 'https://115.com/' } })).json()
    process.stdout.write(`verify:state=${v.state} errno=${v.errno} rc=${v.data?.receive_code ?? '-'} | `)
    if (v.state && v.data?.receive_code && shown < 2) {
      const snap: any = await (await fetch(`https://webapi.115.com/share/snap?share_code=${code}&receive_code=${v.data.receive_code}&offset=0&limit=10`, { headers: { 'User-Agent': UA } })).json()
      console.log(`\n  snap:state=${snap.state} count=${snap.count} listLen=${(snap.list ?? []).length}`)
      if (snap.state) {
        shown++
        console.log(`  顶层字段: ${JSON.stringify(Object.keys(snap))}`)
        console.log(`  首条文件: ${JSON.stringify((snap.list ?? [])[0])?.slice(0, 600)}`)
        process.exit(0)
      }
    }
    console.log('')
  } catch (e: any) { console.log(`失败:${String(e?.message).slice(0, 60)}`) }
  await sleep(1500)
}
console.log(shown ? '' : '本组未遇到活分享（均为失效/码错则符合预期）')
process.exit(0)
