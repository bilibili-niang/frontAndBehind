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
  const s = await one("SELECT COUNT(*) n, MAX(LENGTH(url)) urlMax, AVG(LENGTH(url)) urlAvg, MAX(LENGTH(title)) tMax, MAX(LENGTH(fileTree)) ftMax, AVG(LENGTH(fileTree)) ftAvg FROM share WHERE deletedAt IS NULL")
  console.log('[1] share 行字段长度:', JSON.stringify(s[0]))
  const s2 = await one("SELECT id, LENGTH(url) ul, LENGTH(title) tl, LENGTH(fileTree) ftl, LENGTH(tmdbMeta) tml, LENGTH(aiReviewResult) arl FROM share WHERE deletedAt IS NULL ORDER BY LENGTH(fileTree) DESC LIMIT 3")
  console.log('[2] fileTree 最大 3 行:', JSON.stringify(s2))
  // 该影片 1184 资源的字段累计
  const acc = await one(
    "SELECT COUNT(*) n, SUM(LENGTH(url)) urlSum, SUM(LENGTH(title)) tSum, SUM(LENGTH(fileTree)) ftSum, SUM(LENGTH(tmdbMeta)) tmSum, SUM(LENGTH(aiReviewResult)) arSum FROM share WHERE deletedAt IS NULL AND id IN (SELECT DISTINCT shareId FROM share_item_map WHERE itemId IN (SELECT id FROM share_item WHERE groupKey LIKE 'e:tmdb:940721:%'))"
  )
  console.log('[3] 该影片 1184 资源字段累计:', JSON.stringify(acc[0]))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
