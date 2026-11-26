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
  const items = await one("SELECT id, groupKey, status FROM share_item WHERE groupKey LIKE 'e:tmdb:940721:%'")
  console.log('[1] 该影片季条目:', items.length, '行, status 分布:', JSON.stringify(items.reduce((a: any, x: any) => { a[x.status] = (a[x.status] || 0) + 1; return a }, {})))
  const itemIds = items.map((x: any) => x.id)
  const cols = await one('SHOW COLUMNS FROM share_item_map')
  console.log('[2] share_item_map 列:', cols.map((x: any) => x.Field).join(', '))
  if (itemIds.length) {
    const ph = itemIds.map(() => '?').join(',')
    const edges = await one('SELECT * FROM share_item_map WHERE itemId IN (' + ph + ')', itemIds)
    console.log('[3] 边数:', edges.length)
    if (edges.length) {
      const shareIds = Array.from(new Set(edges.map((e: any) => e.shareId)))
      console.log('    去重资源数:', shareIds.length)
      const ph2 = shareIds.map(() => '?').join(',')
      const sh = await one('SELECT (deletedAt IS NULL) alive, status, COUNT(*) c FROM share WHERE id IN (' + ph2 + ') GROUP BY alive, status', shareIds)
      console.log('[4] 关联资源状态:', JSON.stringify(sh))
      const missing = await one('SELECT COUNT(*) c FROM share WHERE id IN (' + ph2 + ')', shareIds)
      console.log('    资源行存在数:', missing[0].c, '/', shareIds.length)
      const alive = await one('SELECT COUNT(*) c FROM share WHERE id IN (' + ph2 + ') AND deletedAt IS NULL AND status = 0', shareIds)
      console.log('    ★ 活资源(未删+上架):', alive[0].c)
    }
  }
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
