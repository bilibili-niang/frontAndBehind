/**
 * 115 snap 接口批量扫描：判活分类 + 找活分享看文件列表结构（只读 GET）
 * errno 分类：4100010=分享已取消/失效；其他 errno 记录；state=true=活分享（打印文件列表结构）
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [rows] = await conn.query(`SELECT url, extractCode, title FROM share WHERE deletedAt IS NULL AND platform='PAN_115' AND linkStatus IN (0,1) AND fileTree IS NULL ORDER BY id DESC LIMIT 20`)
await conn.end()
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const shareCodeOf = (u: string) => u.match(/\/s\/([a-z0-9]+)/i)?.[1] ?? ''
const stat: Record<string, number> = {}
let aliveShown = 0
for (const r of rows as any[]) {
  const code = shareCodeOf(r.url)
  if (!code) { stat['无法解析share_code'] = (stat['无法解析share_code'] ?? 0) + 1; continue }
  try {
    const res = await fetch(`https://webapi.115.com/share/snap?share_code=${code}&offset=0&limit=115`, { headers: { 'User-Agent': UA } })
    const j: any = await res.json()
    if (j.state === true) {
      stat['活分享'] = (stat['活分享'] ?? 0) + 1
      if (aliveShown < 2) {
        aliveShown++
        console.log(`\n=== 活分享样例：${String(r.title).slice(0, 24)} (${code}) ===`)
        console.log(JSON.stringify({ count: j.count ?? j.total, fileCount: (j.list ?? []).length, shareState: j.share_state, forcelook: j.forcelook, firstFile: (j.list ?? [])[0] }, null, 1).slice(0, 900))
      }
    } else {
      const key = `errno=${j.errno} ${String(j.error ?? '').slice(0, 20)}`
      stat[key] = (stat[key] ?? 0) + 1
    }
  } catch (e: any) { stat[`请求失败:${String(e?.message).slice(0, 30)}`] = (stat[`请求失败:${String(e?.message).slice(0, 30)}`] ?? 0) + 1 }
  await new Promise(r2 => setTimeout(r2, 1200))
}
console.log('\n=== 扫描分类统计（20 条） ===')
for (const [k, v] of Object.entries(stat)) console.log(`- ${k}: ${v}`)
process.exit(0)
