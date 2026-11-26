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
  const n1 = await one('SELECT COUNT(*) c FROM share_item WHERE externalId = ?', ['940721'])
  console.log('[1] share_item externalId=940721 行数:', n1[0].c)
  const r1 = await one('SELECT groupKey, externalSource, externalId, title, status FROM share_item WHERE externalId = ? LIMIT 3', ['940721'])
  console.log('    样本:', JSON.stringify(r1))
  const n2 = await one("SELECT COUNT(*) c FROM share_item WHERE groupKey LIKE 'e:tmdb:%'")
  console.log('[2] groupKey 形如 e:tmdb:* 行数:', n2[0].c)
  const n3 = await one("SELECT COUNT(*) c FROM share_item WHERE groupKey LIKE 'e:%'")
  console.log('[3] groupKey 以 e: 开头行数:', n3[0].c)
  const n4 = await one("SELECT SUBSTRING_INDEX(groupKey, ':', 3) k3, COUNT(*) c FROM share_item WHERE groupKey LIKE 'e:%' GROUP BY k3 ORDER BY c DESC LIMIT 6")
  console.log('[4] e: 前缀 key 的前三段分布:', JSON.stringify(n4))
  const n5 = await one("SELECT groupKey, COUNT(*) c FROM share_item WHERE groupKey LIKE ? GROUP BY groupKey LIMIT 3", ['%tmdb%'])
  console.log('[5] 含 tmdb 的 groupKey 样本:', JSON.stringify(n5))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
