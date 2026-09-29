/**
 * 115 提码 → receive_code → snap 文件列表 全链路实验（只读 GET）
 * 流程：verify(share_code, password) → receive_code → snap(share_code, receive_code) → 文件列表
 */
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
const get = async (u: string) => (await fetch(u, { headers: { 'User-Agent': UA, Referer: 'https://115.com/' } })).json()
for (const r of rows as any[]) {
  const code = shareCodeOf(r.url)
  const pwd = String(r.extractCode).trim()
  if (!code || !pwd) continue
  console.log(`\n=== ${String(r.title).slice(0, 22)} (${code}) pwd=${pwd} ===`)
  try {
    const v: any = await get(`https://webapi.115.com/share/verify?share_code=${code}&password=${encodeURIComponent(pwd)}`)
    console.log(`[verify] state=${v.state} errno=${v.errno} receive_code=${v.data?.receive_code ?? '-'} error=${String(v.error ?? '').slice(0, 30)}`)
    if (v.state && v.data?.receive_code) {
      const snap: any = await get(`https://webapi.115.com/share/snap?share_code=${code}&receive_code=${v.data.receive_code}&offset=0&limit=20`)
      console.log(`[snap] state=${snap.state} count=${snap.count} fileCount=${(snap.list ?? []).length}`)
      if (snap.state) {
        console.log(`[文件列表首条] ${JSON.stringify((snap.list ?? [])[0], null, 1).slice(0, 700)}`)
        console.log(`[全量字段名] ${JSON.stringify(Object.keys(snap).slice(0, 25))}`)
        process.exit(0) // 拿到结构即成功收工
      }
    }
  } catch (e: any) { console.log(`失败: ${e?.message?.slice(0, 80)}`) }
  await new Promise(r2 => setTimeout(r2, 1500))
}
console.log('\n本组样例未走通（均为失效分享则正常）')
process.exit(0)
