import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
const req = createRequire(path.join('Z:/frontAndBehind/backend/apps/crossPlatformBackend', 'package.json'))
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
const env = parseEnv('Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env')
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string) => (await c.query(sql))[0]
  const total = await q("SELECT COUNT(*) c FROM share WHERE fileTree IS NOT NULL") as any[]
  console.log('fileTree 非空总数:', total[0].c)
  const recent = await q("SELECT COUNT(*) c FROM share WHERE fileTree IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.probedAt')) >= '2026-11-24 13:50'") as any[]
  console.log('其中 13:50 后新建（我的脚本）:', recent[0].c)
  const byPlat = await q("SELECT platform, COUNT(*) c FROM share WHERE fileTree IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.probedAt')) >= '2026-11-24 13:50' GROUP BY platform") as any[]
  console.log('新建树平台分布:', JSON.stringify(byPlat))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
