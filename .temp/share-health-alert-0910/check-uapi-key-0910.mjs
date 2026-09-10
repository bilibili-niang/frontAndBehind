/**
 * 只读排查：生产 cron_config pan_crawl_search_providers 的 apiKey 状态（R12 告警指向的真实故障）
 * 用法：cd backend/apps/crossPlatformBackend && node ../../../.temp/check-uapi-key-0910.mjs
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})

const [rows] = await conn.query(
  `SELECT configKey, configValue FROM cron_config WHERE configKey IN ('pan_crawl_search_providers','pan_crawl_default_provider')`
)
for (const row of rows) {
  if (row.configKey === 'pan_crawl_search_providers') {
    const providers = JSON.parse(row.configValue)
    for (const p of providers) {
      // 不脱敏打印：私有仓库规则。但只显示 key 前后 4 位防止抄错
      const key = p.config?.apiKey || p.config?.key || ''
      const masked = key ? `${key.slice(0, 4)}...${key.slice(-4)} (len=${key.length})` : '(空)'
      console.log(`provider ${p.id} type=${p.type} enabled=${p.isEnabled} apiKey=${masked} configKeys=${Object.keys(p.config || {}).join(',')}`)
    }
  } else {
    console.log('default provider:', row.configValue)
  }
}

// 最近 3 条 pan_crawl_task 失败原因
const [tasks] = await conn.query(
  `SELECT id, status, errorMessage, createdAt FROM pan_crawl_task ORDER BY createdAt DESC LIMIT 3`
)
for (const t of tasks) console.log(`task ${t.id.slice(0, 8)} ${t.status} @${new Date(t.createdAt).toISOString().slice(0, 16)}: ${String(t.errorMessage || '').slice(0, 60)}`)

await conn.end()
