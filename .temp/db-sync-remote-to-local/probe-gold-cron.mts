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
const env = parseEnv(path.join(appDir, '.env'))
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
  const cols = await q('SHOW COLUMNS FROM cron_job') as any[]
  console.log('cron_job 列:', cols.map((x: any) => x.Field).join(', '))
  const cj = await q("SELECT * FROM cron_job WHERE name LIKE '%金%' OR name LIKE '%gold%' OR type LIKE '%gold%' OR type LIKE '%market%'") as any[]
  console.log('\n=== 黄金/行情任务 ===')
  cj.forEach((r: any) => {
    const sched = (r as any).cron ?? (r as any).cronExpression ?? (r as any).schedule ?? '-'
    console.log('  id=' + r.id + ' type=' + r.type + ' name=' + r.name + ' enabled=' + r.enabled + ' schedule=' + sched)
    console.log('    lastRunAt=' + (r as any).lastRunAt + ' nextRunAt=' + (r as any).nextRunAt)
  })
  await c.end()
}
main().catch((e: any) => { console.error('探测失败:', e?.message || e); process.exit(1) })
