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
  const cols = (await c.query('SHOW COLUMNS FROM cron_log'))[0] as any[]
  console.log('cron_log 列:', cols.map((x: any) => x.Field).join(', '))
  const timeCol = cols.map((x: any) => x.Field).find((f: string) => /start|begin|create/i.test(f)) || 'id'
  const rows = (await c.query('SELECT * FROM cron_log ORDER BY id DESC LIMIT 15'))[0] as any[]
  console.log('\n最近 15 条执行记录:')
  rows.forEach((r: any) => {
    const brief: any = {}
    for (const k of ['id', 'jobName', 'jobId', 'status', timeCol]) { if (k in r) brief[k] = r[k] }
    console.log('  ' + JSON.stringify(brief).slice(0, 220))
  })
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
