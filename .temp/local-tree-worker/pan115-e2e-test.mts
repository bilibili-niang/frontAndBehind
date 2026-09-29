/**
 * 115 全链路分类实验 v2：snap 分类 → 对 4100012 需码行用库内码 verify → snap 拉文件列表
 * 打印 verify 的完整 error 文本（区分失效/码错），找到活分享即输出结构收工
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [rows] = await conn.query(`SELECT id, url, extractCode, title FROM share WHERE deletedAt IS NULL AND platform='PAN_115' AND linkStatus IN (0,1) AND fileTree IS NULL ORDER BY id DESC LIMIT 40`)
await conn.end()
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const shareCodeOf = (u: string) => u.match(/\/s\/([a-z0-9]+)/i)?.[1] ?? ''
const jget = async (u: string) => (await fetch(u, { headers: { 'User-Agent': UA, Referer: 'https://115.com/' } })).json()
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const stat: Record<string, number> = {}

for (const r of rows as any[]) {
  const code = shareCodeOf(r.url)
  if (!code) continue
  process.stdout.write(`[${String(r.title).slice(0, 12)}] `)
  try {
    const snap: any = await jget(`https://webapi.115.com/share/snap?share_code=${code}&offset=0&limit=10`)
    if (snap.state === true) {
      stat['活分享(免码)'] = (stat['活分享(免码)'] ?? 0) + 1
      console.log(`\n★★★ 活分享(免码) count=${snap.count}`)
      console.log(JSON.stringify({ keys: Object.keys(snap), first: (snap.list ?? [])[0] }, null, 1).slice(0, 800))
      break
    }
    if (snap.errno === 4100012) {
      // 需访问码 = 活分享；用库内码 verify
      const pwd = String(r.extractCode ?? '').trim()
      if (!pwd) { stat['需码且库内无码'] = (stat['需码且库内无码'] ?? 0) + 1; console.log('需码无码'); await sleep(1200); continue }
      const v: any = await jget(`https://webapi.115.com/share/verify?share_code=${code}&password=${encodeURIComponent(pwd)}`)
      if (v.state && v.data?.receive_code) {
        stat['提码成功'] = (stat['提码成功'] ?? 0) + 1
        const snap2: any = await jget(`https://webapi.115.com/share/snap?share_code=${code}&receive_code=${v.data.receive_code}&offset=0&limit=10`)
        console.log(`\n★★★ 提码成功 count=${snap2.count} state=${snap2.state}`)
        console.log(JSON.stringify({ keys: Object.keys(snap2), first: (snap2.list ?? [])[0] }, null, 1).slice(0, 800))
        break
      }
      const key = `需码提码失败:${String(v.error ?? v.errno).slice(0, 24)}`
      stat[key] = (stat[key] ?? 0) + 1
      console.log(key)
    } else {
      const key = `失效(errno=${snap.errno})`
      stat[key] = (stat[key] ?? 0) + 1
      process.stdout.write('失效 | ')
    }
  } catch (e: any) {
    const key = `异常:${String(e?.message).slice(0, 24)}`
    stat[key] = (stat[key] ?? 0) + 1
    process.stdout.write('异常 | ')
  }
  await sleep(1200)
}
console.log('\n=== 分类统计 ===')
for (const [k, v] of Object.entries(stat)) console.log(`- ${k}: ${v}`)
process.exit(0)
