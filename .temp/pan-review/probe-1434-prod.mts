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
const env = parseEnv(path.join(appDir, '.env.development'))  // 远程生产库
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const one = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0] as any[]
  const items = await one("SELECT COUNT(*) c FROM share_item WHERE groupKey LIKE 'e:tmdb:1434:%'")
  console.log('[1] 生产 1434 季条目:', items[0].c)
  const rows = await one(
    "SELECT s.id, LEFT(s.title,24) title, s.sourceType, s.status, s.hasTree, s.deletedAt FROM share s WHERE s.id IN (SELECT DISTINCT shareId FROM share_item_map WHERE itemId IN (SELECT id FROM share_item WHERE groupKey LIKE 'e:tmdb:1434:%') AND status = 0)"
  )
  console.log('[2] 生产关联资源:', rows.length)
  rows.forEach((r: any) => console.log('   ' + JSON.stringify(r)))
  // 对比 940721（成功的那个）
  const r2 = await one(
    "SELECT COUNT(*) c FROM share s WHERE s.deletedAt IS NULL AND s.status = 0 AND s.id IN (SELECT DISTINCT shareId FROM share_item_map WHERE itemId IN (SELECT id FROM share_item WHERE groupKey LIKE 'e:tmdb:940721:%') AND status = 0)"
  )
  console.log('[3] 对照 940721 活资源:', r2[0].c)
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
