/** 验证剩余 pending 标题的清洗效果（只读） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [rows] = await conn.query(`SELECT title FROM share_item WHERE matchStatus='pending'`)
  await conn.end()

  const { cleanTitle } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle')
  for (const r of rows as any[]) {
    const c = cleanTitle(String(r.title))
    console.log(`"${String(r.title).slice(0, 30)}" → "${c.main}"`)
  }
  process.exit(0)
}

void main()
