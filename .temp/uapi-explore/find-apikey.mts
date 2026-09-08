/**
 * 查 cron_config 表中 UAPI provider 的配置（apiKey 打码输出）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/uapi-explore/find-apikey.mts
 */
import fs from 'fs'
import { createRequire } from 'module'

const appRequire = createRequire('Z:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = appRequire('mysql2/promise')

function loadEnv(file: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf-8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return out
}

function mask(v: any): any {
  if (typeof v === 'string' && /key|secret|token/i.test(v)) return v
  return v
}

async function main() {
  const env = loadEnv('Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development')
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT || 3306),
    user: env.USER_NAME,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME
  })
  const [tables]: any = await conn.execute("SHOW TABLES LIKE '%cron%'")
  console.log('cron 相关表:', JSON.stringify(tables))
  const [rows]: any = await conn.execute('SELECT * FROM cron_config')
  for (const r of rows) {
    const key: string = r.configKey || ''
    let val: any
    try { val = JSON.parse(r.configValue) } catch { continue }
    if (!Array.isArray(val)) { console.log(`configKey=${key} (非数组，值略)`); continue }
    console.log(`configKey=${key}, 共 ${val.length} 个 provider:`)
    for (const p of val) {
      const cfg = { ...p, config: { ...p.config } }
      if (cfg.config?.apiKey) cfg.config.apiKey = `<${String(cfg.config.apiKey).length}位>`
      console.log(' -', JSON.stringify(cfg))
    }
  }
  await conn.end()
}
main().catch(e => { console.error('ERR:', e.message); process.exit(1) })
