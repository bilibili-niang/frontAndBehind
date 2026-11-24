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
  const rows = (await c.query("SELECT id, title, url, extractCode, JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.fileCount')) fileCount, JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.totalSize')) totalSize, CAST(JSON_EXTRACT(fileTree, '$.tree') AS CHAR) tree FROM share WHERE deletedAt IS NULL AND aiReviewStatus IS NULL AND fileTree IS NOT NULL"))[0] as any[]
  for (const r of rows) {
    console.log('--- ' + r.id + ' | ' + r.title + ' | fileCount=' + r.fileCount + ' | size=' + (Number(r.totalSize)/1048576).toFixed(1) + 'MB')
    const treeStr = String(r.tree || '')
    console.log('    树样本: ' + treeStr.slice(0, 700))
  }
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
