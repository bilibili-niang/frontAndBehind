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
  const q = async (sql: string) => (await c.query(sql))[0]
  const total = await q('SELECT COUNT(*) c FROM share') as any[]
  console.log('share 总行数:', total[0].c)
  const byStatus = await q('SELECT status, COUNT(*) c FROM share GROUP BY status') as any[]
  console.log('status 分布:', byStatus.map((r: any) => r.status + '=' + r.c).join(' | '))
  const del = await q('SELECT (deletedAt IS NULL) undel, COUNT(*) c FROM share GROUP BY undel') as any[]
  console.log('deletedAt 分布:', del.map((r: any) => (r.undel ? '未删' : '已删') + '=' + r.c).join(' | '))
  const tree = await q("SELECT hasTree, COUNT(*) c FROM share WHERE deletedAt IS NULL GROUP BY hasTree") as any[]
  console.log('未删行 hasTree 分布:', tree.map((r: any) => 'hasTree' + r.hasTree + '=' + r.c).join(' | '))
  const ai = await q("SELECT COALESCE(aiReviewStatus,'(NULL)') s, COUNT(*) c FROM share GROUP BY s ORDER BY c DESC") as any[]
  console.log('aiReviewStatus 分布:', ai.map((r: any) => r.s + '=' + r.c).join(' | '))
  const noTreePlat = await q("SELECT platform, COUNT(*) c FROM share WHERE deletedAt IS NULL AND hasTree = 0 GROUP BY platform ORDER BY c DESC") as any[]
  console.log('未删且无树 按平台:', noTreePlat.map((r: any) => r.platform + '=' + r.c).join(' | '))
  const noTreeAi = await q("SELECT COALESCE(aiReviewStatus,'(NULL)') s, COUNT(*) c FROM share WHERE deletedAt IS NULL AND hasTree = 0 GROUP BY s") as any[]
  console.log('未删且无树 按审查状态:', noTreeAi.map((r: any) => r.s + '=' + r.c).join(' | '))
  const link = await q("SELECT COALESCE(linkStatus,-1) s, COUNT(*) c FROM share WHERE deletedAt IS NULL AND hasTree = 0 GROUP BY s") as any[]
  console.log('未删且无树 按链接状态:', link.map((r: any) => r.s + '=' + r.c).join(' | '))
  const qc = await q("SELECT configKey, LEFT(configValue, 60) v FROM cron_config WHERE configKey LIKE '%quark%' OR configKey LIKE '%cookie%'") as any[]
  console.log('cron_config quark/cookie 键:', qc.map((r: any) => r.configKey + '=' + r.v).join(' | ') || '(无)')
  await c.end()
}
main().catch((e: any) => { console.error('统计失败:', e?.message || e); process.exit(1) })
