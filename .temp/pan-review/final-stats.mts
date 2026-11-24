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
  const st = await q('SELECT status, COUNT(*) c FROM share GROUP BY status') as any[]
  console.log('status:', st.map((r: any) => r.status + '=' + r.c).join(' | '))
  const del = await q('SELECT (deletedAt IS NULL) u, COUNT(*) c FROM share GROUP BY u') as any[]
  console.log('deletedAt:', del.map((r: any) => (r.u ? '未删' : '已删') + '=' + r.c).join(' | '))
  const tree = await q('SELECT (fileTree IS NOT NULL) h, COUNT(*) c FROM share WHERE deletedAt IS NULL GROUP BY h') as any[]
  console.log('未删行建树:', tree.map((r: any) => (r.h ? '有树' : '无树') + '=' + r.c).join(' | '))
  const ai = await q("SELECT COALESCE(aiReviewStatus,'(NULL)') s, COUNT(*) c FROM share GROUP BY s ORDER BY c DESC") as any[]
  console.log('aiReviewStatus:', ai.map((r: any) => r.s + '=' + r.c).join(' | '))
  const cron = await q('SELECT COUNT(*) c FROM cron_job WHERE enabled = 1') as any[]
  console.log('cron_job enabled=1:', cron[0].c)
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
