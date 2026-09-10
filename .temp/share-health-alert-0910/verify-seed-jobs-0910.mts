/**
 * R11/R12 自测：seedBuiltinJobs 幂等落库（S1.4 补充 / S2.5b）
 *
 * dev 环境 CRON_ENABLED!=true 不跑 initCron（生产才 seed），本脚本直调 seed 验证：
 *  1) 首跑：shareHealth/alertCheck 两 seed 落 cron_job
 *  2) 复跑：幂等（按 type+name 判重，不重复插行）
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/verify-seed-jobs-0910.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
backendRequire('dotenv').config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

await import('@/config/db')
const { seedBuiltinJobs } = await import('../../backend/apps/crossPlatformBackend/src/cron')
const mysql = backendRequire('mysql2/promise')

async function count(conn: any) {
  const [rows]: any = await conn.query(
    `SELECT type, COUNT(*) c FROM cron_job WHERE type IN ('shareHealth','alertCheck') GROUP BY type`
  )
  return rows
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })

  await seedBuiltinJobs()
  const after1 = await count(conn)
  console.log('首跑后:', JSON.stringify(after1))
  const ok1 = after1.length === 2 && after1.every((r: any) => r.c === 1)
  console.log(ok1 ? '✅ 两个 seed 各落 1 行' : '❌ seed 落库异常')

  await seedBuiltinJobs()
  const after2 = await count(conn)
  const ok2 = JSON.stringify(after2) === JSON.stringify(after1)
  console.log(ok2 ? '✅ 复跑幂等（行数不变）' : '❌ 复跑产生重复')

  const [rows]: any = await conn.query(
    `SELECT name, type, enabled, intervalValue, intervalUnit FROM cron_job WHERE type IN ('shareHealth','alertCheck')`
  )
  console.log('seed 详情:', JSON.stringify(rows))

  await conn.end()
  process.exit(ok1 && ok2 ? 0 : 1)
}

main().catch(e => { console.error('自测脚本异常:', e?.message || e); process.exit(1) })
