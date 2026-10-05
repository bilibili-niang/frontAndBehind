/** 检查 09-30 导入波次 fileTree 的实际内容形态（只读） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [r] = await conn.query(`SELECT id, title, fileTree FROM share
    WHERE sourceType='import' AND createdAt >= '2026-09-30 17:00:00' AND createdAt <= '2026-09-30 19:00:00'
    LIMIT 3`)
  for (const row of r as any[]) {
    console.log('---', String(row.title).slice(0, 24))
    console.log('fileTree:', JSON.stringify(row.fileTree).slice(0, 300))
  }
  const [agg] = await conn.query(`SELECT
    JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.version')) v,
    COUNT(*) n
    FROM share WHERE sourceType='import' AND createdAt >= '2026-09-30 17:00:00' AND createdAt <= '2026-09-30 19:00:00'
    GROUP BY v`)
  console.log('version 分布:', JSON.stringify(agg))
  await conn.end()
}

void main()
