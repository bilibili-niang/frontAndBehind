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
  const q1 = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0] as any[]
  const gk = await q1('SELECT groupKey, externalId, COUNT(*) n FROM share_item WHERE externalId = ? GROUP BY groupKey, externalId', ['940721'])
  console.log('externalId=940721:', JSON.stringify(gk))
  const gk2 = await q1("SELECT groupKey, COUNT(*) n FROM share_item WHERE groupKey LIKE ? GROUP BY groupKey LIMIT 10", ['%940721%'])
  console.log('groupKey 含 940721:', JSON.stringify(gk2))
  const sh = await q1('SELECT id, title, status, deletedAt FROM share WHERE CAST(tmdbMeta AS CHAR) LIKE ?', ['%940721%'])
  console.log('share.tmdbMeta 含 940721:', sh.length, '行')
  sh.forEach((r: any) => console.log('  ' + JSON.stringify(r)))
  // 全表 groupKey 形态样本（看 e:tmdb: 是否存在）
  const sample = await q1("SELECT groupKey FROM share_item WHERE groupKey LIKE 'e:%' LIMIT 5")
  console.log('e: 前缀 groupKey 样本:', JSON.stringify(sample))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
