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
const rc = parseEnv(path.join(appDir, '.env.development'))
async function main() {
  const c = await mysql2.createConnection({ host: rc.DATABASE_HOST, port: Number(rc.DATABASE_PORT), user: rc.USER_NAME, password: rc.DATABASE_PASSWORD, database: rc.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string) => (await c.query(sql))[0]
  const a = await q("SELECT COUNT(*) c FROM share WHERE deletedAt IS NOT NULL") as any[]
  console.log('远程已软删总数:', a[0].c)
  const b = await q("SELECT COUNT(*) c FROM share WHERE fileTree IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.probedAt')) >= '2026-11-24 13:50'") as any[]
  console.log('远程今日新建树:', b[0].c)
  const d = await q("SELECT COUNT(*) c FROM share WHERE aiReviewStatus IS NOT NULL AND aiReviewedAt >= '2026-11-24 13:50'") as any[]
  console.log('远程今日新写审查:', d[0].c)
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
