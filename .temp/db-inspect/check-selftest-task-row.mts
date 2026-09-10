/**
 * 只读核对：接口自测任务在 pan_crawl_task 表的落库字段
 * 验证点：keywordLimit=20 / cooldownDays=10 / providerId=NULL / autoImport=1（列默认）
 */
import { createRequire } from 'node:module'

const require = createRequire('Z:/frontAndBehind/backend/package.json')
const dotenv = require('dotenv') as typeof import('dotenv')
const mysql = require('mysql2/promise') as typeof import('mysql2/promise')

const env = dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' }).parsed || {}

async function main() {
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT || 3306),
    user: env.USER_NAME,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME,
  })
  const [rows] = await conn.query(
    "SELECT id, mode, status, keywordLimit, pageLimit, providerId, cooldownDays, autoImport, totalKeywords, keywords, remark FROM pan_crawl_task WHERE remark='接口自测-可删' ORDER BY createdAt DESC LIMIT 1",
  )
  console.log(JSON.stringify((rows as any[])[0], null, 2))
  await conn.end()
}
main().catch((e) => { console.error('查询失败:', e.message); process.exit(1) })
