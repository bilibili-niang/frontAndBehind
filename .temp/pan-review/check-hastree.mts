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
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
  const q = async (sql: string) => (await c.query(sql))[0]
  const gen = await q("SHOW CREATE TABLE share") as any[]
  const ddl = String(Object.values(gen[0])[1] || '')
  const m = ddl.match(/hasTree[^,]*,/g)
  console.log('DDL 中 hasTree 定义:', m ? m[0] : '(未找到)')
  const matrix = await q('SELECT hasTree, (fileTree IS NULL) isnull, COUNT(*) c FROM share GROUP BY hasTree, isnull') as any[]
  console.log('矩阵 hasTree/fileTreeNull:', JSON.stringify(matrix))
  const emptyTree = await q("SELECT COUNT(*) c FROM share WHERE fileTree IS NOT NULL AND (JSON_EXTRACT(fileTree, '$.tree') IS NULL OR JSON_LENGTH(JSON_EXTRACT(fileTree, '$.tree')) = 0)") as any[]
  console.log('fileTree 有列但 tree 空:', emptyTree[0].c)
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
