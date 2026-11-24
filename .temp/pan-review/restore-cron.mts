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
  const backup: Array<{ id: string; name: string; enabled: number }> = JSON.parse(readFileSync(path.join(scriptDir, 'cron-job-enabled-backup.json'), 'utf8'))
  const shouldOn = backup.filter((b) => b.enabled === 1).map((b) => b.id)
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
  if (shouldOn.length) {
    const ph = shouldOn.map(() => '?').join(',')
    const [rs]: any[] = await c.query('UPDATE cron_job SET enabled = 1 WHERE id IN (' + ph + ')', shouldOn)
    console.log('已恢复 enabled=1:', rs.affectedRows, '条')
  }
  const now = (await c.query('SELECT COUNT(*) c FROM cron_job WHERE enabled = 1'))[0] as any[]
  console.log('当前本地 enabled=1 总数:', now[0].c, '（备份时为', shouldOn.length, '）')
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
