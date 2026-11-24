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
  const m = await q("SELECT platform, (extractCode IS NULL OR extractCode = '') noCode, COUNT(*) c FROM share WHERE deletedAt IS NULL AND hasTree = 0 GROUP BY platform, noCode ORDER BY platform, noCode") as any[]
  console.log('无树行 提取码存量矩阵:')
  m.forEach((r: any) => console.log('  ' + r.platform.padEnd(8) + (r.noCode ? '无码' : '有码') + ' = ' + r.c))
  const baiduCodeReason = await q("SELECT (extractCode IS NULL OR extractCode='') noCode, COUNT(*) c FROM share WHERE deletedAt IS NULL AND hasTree = 0 AND platform='BAIDU' AND linkCheckReason LIKE '%需提取码%' GROUP BY noCode") as any[]
  console.log('百度"需提取码"原因行的码存量:', JSON.stringify(baiduCodeReason))
  const samples = await q("SELECT id, title, url, extractCode, linkCheckReason FROM share WHERE deletedAt IS NULL AND hasTree = 0 AND platform='BAIDU' AND extractCode IS NOT NULL AND extractCode <> '' LIMIT 3") as any[]
  console.log('有码但没建树的样本:')
  samples.forEach((r: any) => console.log('  ' + r.id.slice(0, 8) + ' | ' + r.title.slice(0, 30) + ' | 码=' + r.extractCode + ' | ' + String(r.linkCheckReason).slice(0, 60)))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
