import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
const req = createRequire(path.join(appDir, 'package.json'))
let mysql2: any
try { mysql2 = req('mysql2/promise') } catch { mysql2 = createRequire(req.resolve('sequelize'))('mysql2/promise') }
function parseEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
      const i = line.indexOf('=')
      env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  return env
}
const env = parseEnv(path.join(appDir, '.env.development'))
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const one = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0] as any[]
  const m = await one("SELECT COUNT(*) c, SUM(viewCount = 0 AND createdAt < DATE_SUB(NOW(), INTERVAL 30 DAY)) match_offlineExpire, SUM(viewCount > 0) has_view, MAX(viewCount) max_view FROM share WHERE status = 1 AND deletedAt IS NULL")
  console.log('[1] 下架行 vs offlineExpire 规则(viewCount=0且创建>30天):', JSON.stringify(m[0]))
  const m2 = await one("SELECT SUM(viewCount = 0) zero_view, MIN(createdAt) oldest, MAX(createdAt) newest FROM share WHERE status = 1 AND deletedAt IS NULL")
  console.log('[2] 下架行 viewCount=0 数 / 创建时间范围:', JSON.stringify(m2[0]))
  const online = await one("SELECT COUNT(*) c, SUM(viewCount = 0) zero_view FROM share WHERE status = 0 AND deletedAt IS NULL")
  console.log('[3] 上架行对照:', JSON.stringify(online[0]))
  const job = await one("SELECT name, schedule, enabled, lastRunAt, nextRunAt FROM cron_job WHERE name LIKE '%Share 维护%' OR name LIKE '%shareMaintain%' LIMIT 3")
  console.log('[4] shareMaintain 调度:', JSON.stringify(job))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
