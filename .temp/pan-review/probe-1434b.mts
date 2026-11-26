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
  const one = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0] as any[]
  const rows = await one(
    "SELECT s.id, s.title, s.platform, s.sourceType, s.status, s.hasTree, s.deletedAt FROM share s WHERE s.id IN (SELECT DISTINCT shareId FROM share_item_map WHERE itemId IN (SELECT id FROM share_item WHERE groupKey LIKE 'e:tmdb:1434:%') AND status = 0)"
  )
  console.log('[1] 1434 关联资源明细:')
  rows.forEach((r: any) => console.log('   ' + JSON.stringify(r).slice(0, 220)))
  const st = await one("SELECT DISTINCT sourceType FROM share WHERE deletedAt IS NULL")
  console.log('[2] 库中出现过的 sourceType:', JSON.stringify(st.map((x: any) => x.sourceType)))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
