/** 09-30 导入波次的树/哨兵状态盘点（只读） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const q = async (label: string, sql: string) => {
    const [r] = await conn.query(sql)
    console.log(label, JSON.stringify(r).slice(0, 800))
  }
  await q('09-30 导入波次的树/哨兵状态:', `SELECT
    COUNT(*) total,
    SUM(fileTree IS NULL) fileTreeNull,
    SUM(JSON_EXTRACT(fileTree,'$.noTreeProbedAt') IS NOT NULL) sentinel,
    MIN(JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt'))) oldestSentinel,
    MAX(JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt'))) newestSentinel,
    SUM(linkStatus=0) unchecked, SUM(linkStatus=1) valid, SUM(linkStatus=2) invalid
    FROM share WHERE sourceType='import' AND createdAt >= '2026-09-30 17:00:00' AND createdAt <= '2026-09-30 19:00:00'`)
  await conn.end()
}

void main()
