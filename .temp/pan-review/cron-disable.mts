import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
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
  const rows = await q('SELECT id, name, enabled FROM cron_job') as any[]
  writeFileSync(path.join(scriptDir, 'cron-job-enabled-backup.json'), JSON.stringify(rows, null, 2))
  console.log('已备份', rows.length, '条 cron_job enabled 状态 →', path.join(scriptDir, 'cron-job-enabled-backup.json'))
  console.log('原 enabled=1 的任务:', rows.filter((r: any) => r.enabled === 1).map((r: any) => r.name).join('、') || '(无)')
  const [rs]: any[] = await c.query('UPDATE cron_job SET enabled = 0 WHERE enabled = 1')
  console.log('已临时禁用:', rs.affectedRows, '条（本地库，事后从备份恢复）')
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
