/** itemAutoMatch 单条诊断 v2（mysql2 查样本 + 进程内调 cleanTitle/searchAll） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [rows] = await conn.query(`SELECT id, title, kind FROM share_item WHERE matchStatus='pending' AND kind IN ('movie','tv') LIMIT 3`)
  const items = rows as any[]
  await conn.end()

  const { cleanTitle } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle')
  const { itemAutoMatchService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService')
  const svc = itemAutoMatchService as any

  for (const it of items) {
    const c = cleanTitle(it.title)
    console.log(`"${String(it.title).slice(0, 34)}" → main="${c.main}" eng="${c.english}" year=${c.year}`)
    // 进程内跑一次真实搜索（与 matchOne 同款调用）
    const t0 = Date.now()
    try {
      const res = await svc.searchAll(c.main || it.title)
      const counts = Object.fromEntries(Object.entries(res).map(([k, v]: any) => [k, v?.results?.length ?? 0]))
      console.log(`   searchAll ${Date.now() - t0}ms:`, JSON.stringify(counts))
    } catch (e) {
      console.log(`   searchAll 抛错(${Date.now() - t0}ms):`, (e as Error).message.slice(0, 120))
    }
  }
  process.exit(0)
}

void main()
