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
  const items = await one("SELECT id, groupKey, status FROM share_item WHERE groupKey LIKE 'e:tmdb:1434:%'")
  console.log('[1] 1434 季条目:', items.length, '· status分布:', JSON.stringify(items.reduce((a: any, x: any) => { a[x.status] = (a[x.status] || 0) + 1; return a }, {})))
  if (!items.length) { console.log('→ 无条目，404 合理'); await c.end(); return }
  const ids = items.map((x: any) => x.id)
  const ph = ids.map(() => '?').join(',')
  const edges = await one('SELECT COUNT(*) c FROM share_item_map WHERE itemId IN (' + ph + ') AND status = 0', ids)
  console.log('[2] 活边数:', edges[0].c)
  const sh = await one(
    'SELECT s.deletedAt IS NULL alive, s.status, s.hasTree, COUNT(*) c FROM share s WHERE s.id IN (SELECT DISTINCT shareId FROM share_item_map WHERE itemId IN (' + ph + ') AND status = 0) GROUP BY alive, s.status, s.hasTree',
    ids)
  console.log('[3] 关联资源(未删/状态/有树):', JSON.stringify(sh))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
