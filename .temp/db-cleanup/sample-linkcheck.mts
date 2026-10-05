/** 抽样：无树未检测夸克导入行的链接检测（5 条，只检测不删除） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

const TOKEN = process.env.PURGE_TOKEN!
const BASE = 'http://localhost:3279'

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [rows] = await conn.query(`SELECT id, title, url FROM share
    WHERE deletedAt IS NULL AND sourceType='import' AND platform='QUARK' AND linkStatus=0
      AND NOT (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)
    ORDER BY createdAt DESC LIMIT 5`)
  const samples = (rows as any[]).map(r => ({ id: String(r.id), title: String(r.title).slice(0, 24), url: String(r.url).slice(0, 50) }))
  console.log('抽样 5 条:', JSON.stringify(samples, null, 1))
  await conn.end()

  // 触发链接检测（异步任务）
  const r = await fetch(`${BASE}/api/share/link-check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Blade-Auth': TOKEN },
    body: JSON.stringify({ ids: samples.map(s => s.id) }),
    signal: AbortSignal.timeout(30000)
  })
  console.log('link-check 触发:', JSON.stringify(await r.json()).slice(0, 200))
}

void main()
