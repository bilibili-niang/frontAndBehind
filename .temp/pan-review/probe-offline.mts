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
const env = parseEnv(path.join(appDir, '.env.development'))  // 生产库
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const one = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0] as any[]
  const total = await one("SELECT SUM(status=0) on_, SUM(status=1) off_, COUNT(*) all_ FROM share WHERE deletedAt IS NULL")
  console.log('[1] 总量:', JSON.stringify(total[0]))
  const byAi = await one("SELECT COALESCE(aiReviewStatus,'(NULL)') s, COUNT(*) c FROM share WHERE status=1 AND deletedAt IS NULL GROUP BY s ORDER BY c DESC")
  console.log('[2] 下架按 aiReviewStatus:', JSON.stringify(byAi))
  const byPlat = await one("SELECT platform, COUNT(*) c FROM share WHERE status=1 AND deletedAt IS NULL GROUP BY platform ORDER BY c DESC LIMIT 8")
  console.log('[3] 下架按平台:', JSON.stringify(byPlat))
  const byDay = await one("SELECT DATE(aiReviewedAt) d, COUNT(*) c FROM share WHERE status=1 AND deletedAt IS NULL AND aiReviewedAt IS NOT NULL GROUP BY d ORDER BY d DESC LIMIT 15")
  console.log('[4] 下架按审查日期(aiReviewedAt):', JSON.stringify(byDay))
  const byUpd = await one("SELECT DATE(updatedAt) d, COUNT(*) c FROM share WHERE status=1 AND deletedAt IS NULL GROUP BY d ORDER BY d DESC LIMIT 15")
  console.log('[5] 下架按最后更新日期:', JSON.stringify(byUpd))
  const reasons = await one("SELECT LEFT(COALESCE(linkCheckReason,'(空)'), 70) r, COUNT(*) c FROM share WHERE status=1 AND deletedAt IS NULL GROUP BY r ORDER BY c DESC LIMIT 12")
  console.log('[6] 下架行 linkCheckReason 分布:', JSON.stringify(reasons, null, 1))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
