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
  const byCreate = await one("SELECT DATE(createdAt) d, status, COUNT(*) c FROM share WHERE createdAt >= '2026-11-01' GROUP BY d, status ORDER BY d DESC, status LIMIT 40")
  console.log('[1] 11月以来 按创建日×状态:', JSON.stringify(byCreate))
  const dedup = await one("SELECT SUM(aiReviewResult LIKE '%dedup%') has_dedup, COUNT(*) c FROM share WHERE status=1 AND deletedAt IS NULL")
  console.log('[2] 下架行中 aiReviewResult 含 dedup 标记:', JSON.stringify(dedup[0]))
  const dedupSample = await one("SELECT id, LEFT(aiReviewResult, 300) r, LEFT(linkCheckReason, 80) lr FROM share WHERE status=1 AND aiReviewResult LIKE '%dedup%' LIMIT 3")
  console.log('[3] dedup 样本:')
  dedupSample.forEach((r: any) => console.log('   ' + JSON.stringify(r)))
  const bySource = await one("SELECT sourceType, status, COUNT(*) c FROM share WHERE deletedAt IS NULL GROUP BY sourceType, status ORDER BY sourceType, status")
  console.log('[4] sourceType × status:', JSON.stringify(bySource))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
