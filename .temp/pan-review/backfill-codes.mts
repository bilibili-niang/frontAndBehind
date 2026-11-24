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
  const rows = (await c.query("SELECT id, url FROM share WHERE deletedAt IS NULL AND platform = 'BAIDU' AND (extractCode IS NULL OR extractCode = '') AND url LIKE '%pwd=%'"))[0] as any[]
  console.log('URL 带 pwd 且无码的行:', rows.length)
  let patched = 0, skipped = 0
  for (const r of rows) {
    const code = r.url.match(/[?&](?:pwd|p)=([0-9a-zA-Z]{4})(?=&|$)/i)?.[1]
    if (!code) { skipped++; continue }
    await c.query('UPDATE share SET extractCode = ?, updatedAt = NOW() WHERE id = ? AND (extractCode IS NULL OR extractCode = ?)', [code, r.id, ''])
    patched++
  }
  console.log('已回补 extractCode:', patched, '· 跳过(无有效码):', skipped)
  const left = (await c.query("SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND platform='BAIDU' AND (extractCode IS NULL OR extractCode='') AND url LIKE '%pwd=%'"))[0] as any[]
  console.log('剩余 URL 带码未回补:', left[0].c)
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
