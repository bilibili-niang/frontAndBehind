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

  console.log('========== app_log ==========')
  const cols = await one('SHOW COLUMNS FROM app_log')
  console.log('列:', cols.map((x: any) => x.Field).join(', '))
  const colNames = cols.map((x: any) => x.Field)
  const has = (n: string) => colNames.includes(n)
  const total = await one('SELECT COUNT(*) c, MIN(' + (has('createdAt') ? 'createdAt' : colNames[0]) + ') oldest FROM app_log')
  console.log('总行数:', total[0].c, '· 最早:', total[0].oldest)
  if (has('level')) {
    const lv = await one("SELECT level, COUNT(*) c FROM app_log WHERE createdAt >= NOW() - INTERVAL 24 HOUR GROUP BY level ORDER BY c DESC")
    console.log('近24h 按级别:', JSON.stringify(lv))
    const err = await one("SELECT DATE_FORMAT(createdAt, '%H:%i') t, LEFT(message, 150) msg FROM app_log WHERE level IN ('ERROR','error','FATAL','fatal') AND createdAt >= NOW() - INTERVAL 24 HOUR ORDER BY createdAt DESC LIMIT 15")
    console.log('近24h ERROR 样本(最多15条):')
    err.forEach((r: any) => console.log('  [' + r.t + '] ' + String(r.msg).replace(/\s+/g, ' ')))
    const errAgg = await one("SELECT LEFT(message, 90) msg, COUNT(*) c FROM app_log WHERE level IN ('ERROR','error','FATAL','fatal') AND createdAt >= NOW() - INTERVAL 24 HOUR GROUP BY LEFT(message, 90) ORDER BY c DESC LIMIT 12")
    console.log('近24h ERROR 聚合 TOP12:')
    errAgg.forEach((r: any) => console.log('  ' + r.c + '次 | ' + String(r.msg).replace(/\s+/g, ' ').slice(0, 120)))
  } else {
    console.log('(无 level 列，样本3条)')
    const s = await one('SELECT * FROM app_log ORDER BY ' + (has('createdAt') ? 'createdAt DESC' : 'id DESC') + ' LIMIT 3')
    s.forEach((r: any) => console.log('  ' + JSON.stringify(r).slice(0, 250)))
  }

  console.log('\n========== cron_log 近24h ==========')
  const cstat = await one("SELECT status, COUNT(*) c FROM cron_log WHERE startedAt >= NOW() - INTERVAL 24 HOUR GROUP BY status")
  console.log('状态分布:', JSON.stringify(cstat))
  const cf = await one("SELECT DATE_FORMAT(startedAt, '%m-%d %H:%i') t, jobName, LEFT(COALESCE(errorMessage, message), 160) msg FROM cron_log WHERE startedAt >= NOW() - INTERVAL 24 HOUR AND status <> 'success' ORDER BY startedAt DESC LIMIT 15")
  console.log('非 success 记录(最多15条):')
  cf.forEach((r: any) => console.log('  [' + r.t + '] ' + String(r.jobName).slice(0, 30) + ' | ' + String(r.msg).replace(/\s+/g, ' ')))
  const cjobs = await one("SELECT jobName, COUNT(*) n, SUM(status='success') ok FROM cron_log WHERE startedAt >= NOW() - INTERVAL 24 HOUR GROUP BY jobName ORDER BY n DESC LIMIT 12")
  console.log('24h 各任务执行:', JSON.stringify(cjobs))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
