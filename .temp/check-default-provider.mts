/**
 * 只读检查：cron_config 表中当前默认搜索 provider 是谁
 * 用途：POST /pan-crawl/task 传参简化梳理——确认 providerId 摘除后走默认的安全性
 */
import { createRequire } from 'node:module'

const require = createRequire('Z:/frontAndBehind/backend/package.json')
const dotenv = require('dotenv') as typeof import('dotenv')
const path = require('node:path') as typeof import('node:path')
const mysql = require('mysql2/promise') as typeof import('mysql2/promise')

const env = dotenv.config({ path: path.resolve('Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env') }).parsed || {}

async function main() {
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT || 3306),
    user: env.DATABASE_USER || env.USER_NAME,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME,
  })
  const [rows] = await conn.query(
    "SELECT configKey, configValue FROM cron_config WHERE configKey IN ('pan_crawl_default_provider','pan_crawl_search_providers')",
  )
  for (const r of rows as any[]) {
    if (r.configKey === 'pan_crawl_search_providers') {
      const list = JSON.parse(r.configValue)
      console.log('provider 列表:')
      for (const p of list) {
        console.log(`  - id=${p.id} type=${p.type} name=${p.name} isEnabled=${p.isEnabled} isDefault(标记)=${p.isDefault}`)
      }
    } else {
      console.log(`当前默认 provider id = ${r.configValue}`)
    }
  }
  await conn.end()
}
main().catch((e) => { console.error('查询失败:', e.message); process.exit(1) })
