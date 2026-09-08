/**
 * 查 share 表今天（2026-09-08）新增的记录 + 最近 5 条写入，确认本次爬取任务是否有真实入库
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/rezero-query-db.mts
 */
import fs from 'fs'
import { createRequire } from 'module'

const appRequire = createRequire('Z:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = appRequire('mysql2/promise')

function loadEnv(file: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf-8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return out
}

async function main() {
  const env = loadEnv('Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development')
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT || 3306),
    user: env.USER_NAME || env.DATABASE_USER,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME
  })

  // 任务执行时段（今天 14:00~14:05 本地时间）写入的记录
  const [todayRows]: any = await conn.execute(
    `SELECT id, title, url, searchQuery, createdAt FROM share WHERE createdAt >= '2026-09-08 00:00:00' ORDER BY createdAt DESC LIMIT 20`
  )
  console.log(`今天(2026-09-08)新增 ${todayRows.length} 条：`)
  for (const r of todayRows) {
    console.log(`- ${JSON.stringify(r.createdAt)} | ${r.title?.slice(0, 50)}`)
    console.log(`  url: ${r.url} | searchQuery: ${r.searchQuery}`)
  }

  // 无论日期，看全表最近 5 条写入
  const [recent]: any = await conn.execute(
    `SELECT title, url, searchQuery, createdAt FROM share ORDER BY createdAt DESC LIMIT 5`
  )
  console.log(`\n全表最近 5 条写入：`)
  for (const r of recent) {
    console.log(`- ${JSON.stringify(r.createdAt)} | ${r.title?.slice(0, 50)} | searchQuery: ${r.searchQuery}`)
  }

  const [cnt]: any = await conn.execute(`SELECT COUNT(*) AS c FROM share`)
  console.log(`\nshare 表总数: ${cnt[0].c}`)
  await conn.end()
}
main()
