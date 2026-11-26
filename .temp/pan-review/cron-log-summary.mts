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
  const q = async (sql: string) => (await c.query(sql))[0]
  const last = await q("SELECT startedAt, jobName, status FROM cron_log WHERE startedAt >= '2026-11-24 20:00:00' ORDER BY startedAt DESC LIMIT 5") as any[]
  console.log('最后 5 条执行:')
  last.forEach((r: any) => console.log('  ' + r.startedAt + ' | ' + r.jobName.slice(0, 30) + ' | ' + r.status))
  const cnt = await q("SELECT COUNT(*) total, MIN(startedAt) firstAt, MAX(startedAt) lastAt FROM cron_log WHERE startedAt >= '2026-11-24 20:00:00'") as any[]
  console.log('总量:', JSON.stringify(cnt[0]))
  const sen = await q("SELECT jobName, startedAt, status FROM cron_log WHERE startedAt >= '2026-11-24 20:00:00' AND (jobName LIKE '%aiReview%' OR jobName LIKE '%AI 资源审查%' OR jobName LIKE '%seoPush%' OR jobName LIKE '%SEO%' OR jobName LIKE '%mailReport%' OR jobName LIKE '%数据日报%') ORDER BY startedAt") as any[]
  console.log('敏感任务（LLM/SEO/邮件）明细:')
  sen.forEach((r: any) => console.log('  ' + r.startedAt + ' | ' + r.jobName.slice(0, 40) + ' | ' + r.status))
  if (!sen.length) console.log('  （无）')
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
