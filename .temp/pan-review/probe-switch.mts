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
  const jobs = await one("SELECT id, name, enabled, CAST(config AS CHAR) cfg FROM cron_job WHERE name LIKE '%Share 维护%' OR type LIKE '%shareMaintain%' OR type LIKE '%Maintain%'")
  console.log('[1] 生产 shareMaintain 任务:')
  jobs.forEach((j: any) => console.log('   ' + JSON.stringify(j).slice(0, 500)))
  const wf = await one("SELECT id, name, enabled, CAST(config AS CHAR) cfg FROM cron_job WHERE config LIKE '%offlineExpire%' OR config LIKE '%OfflineExpire%'")
  console.log('[2] config 含 offlineExpire 的任务:', wf.length)
  wf.forEach((j: any) => console.log('   ' + JSON.stringify(j).slice(0, 500)))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
