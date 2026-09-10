/**
 * 排查 UAPI apiKey 现状（用户指令 2026-09-10）：只报存在性/长度/前后 3 位，不打印明文。
 * 检查两处存储：cron_config 'pan_crawl_search_providers' JSON 与 pan_crawl_search_provider 表。
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
await import('@/config/db')

const mask = (v: unknown) => {
  const s = String(v ?? '')
  if (!s) return '（空）'
  return `${s.slice(0, 3)}***${s.slice(-3)}（len=${s.length}）`
}

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})

// 1) cron_config JSON 配置（ProviderConfigService 的实际读取源）
const CronConfigRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/CronConfigRepository')).default
const repo = new CronConfigRepository()
const providers = await repo.getJson<any[]>('pan_crawl_search_providers', [])
console.log(`cron_config pan_crawl_search_providers：${providers.length} 个 provider`)
for (const p of providers) {
  console.log(`  [${p.isDefault ? '默认' : '    '}] ${p.name} type=${p.type} isEnabled=${p.isEnabled}`)
  console.log(`         config.apiKey = ${mask(p.config?.apiKey)}`)
  console.log(`         config 其余键 = ${Object.keys(p.config || {}).join(',')}`)
}
const def = await repo.getJson<string | null>('pan_crawl_default_provider', null)
console.log(`cron_config pan_crawl_default_provider = ${def}`)

// 2) provider 表（对照）
const [rows]: any = await conn.query(`SELECT name, isDefault, enabled, config FROM pan_crawl_search_provider WHERE deletedAt IS NULL`)
for (const r of rows) {
  let cfg: any = {}
  try { cfg = typeof r.config === 'string' ? JSON.parse(r.config) : (r.config || {}) } catch {}
  console.log(`表行: ${r.name} isDefault=${r.isDefault} enabled=${r.enabled} config.apiKey=${mask(cfg.apiKey)}`)
}

await conn.end()
process.exit(0)
