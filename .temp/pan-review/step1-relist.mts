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
  const q = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
  const before = await q('SELECT status, COUNT(*) c FROM share GROUP BY status') as any[]
  console.log('UPDATE 前 status 分布:', before.map((r: any) => r.status + '=' + r.c).join(' | '))
  const illegal = await q("SELECT COUNT(*) c FROM share WHERE status = 1 AND aiReviewStatus = 'offline_illegal'") as any[]
  console.log('其中 offline_illegal（违法下架，将一并重新上架）:', illegal[0].c)
  const [rs]: any[] = await c.query('UPDATE share SET status = 0, updatedAt = NOW() WHERE status <> 0')
  console.log('已更新行数:', rs.affectedRows, '（全部置为上架 status=0）')
  const after = await q('SELECT status, COUNT(*) c FROM share GROUP BY status') as any[]
  console.log('UPDATE 后 status 分布:', after.map((r: any) => r.status + '=' + r.c).join(' | '))
  const del = await q('SELECT COUNT(*) c FROM share WHERE deletedAt IS NOT NULL') as any[]
  console.log('deletedAt 非空行数:', del[0].c, '（当前已全部未删除，任务1 的删除项无需变更）')
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
