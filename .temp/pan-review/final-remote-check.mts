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
const rc = parseEnv(path.join(appDir, '.env.development'))
const lc = parseEnv(path.join(appDir, '.env'))
async function main() {
  const remote = await mysql2.createConnection({ host: rc.DATABASE_HOST, port: Number(rc.DATABASE_PORT), user: rc.USER_NAME, password: rc.DATABASE_PASSWORD, database: rc.DATABASE_NAME, dateStrings: true })
  const local = await mysql2.createConnection({ host: lc.DATABASE_HOST, port: Number(lc.DATABASE_PORT), user: lc.USER_NAME, password: lc.DATABASE_PASSWORD, database: lc.DATABASE_NAME, dateStrings: true })
  const ldel = (await local.query('SELECT id FROM share WHERE deletedAt IS NOT NULL'))[0] as any[]
  const ids = ldel.map((r: any) => r.id)
  let deletedOnRemote = 0
  for (const g of []) { void g }
  const ph = ids.map(() => '?').join(',')
  const rd = (await remote.query('SELECT COUNT(*) c FROM share WHERE id IN (' + ph + ') AND deletedAt IS NOT NULL', ids))[0] as any[]
  deletedOnRemote = rd[0].c
  const rcode = (await remote.query("SELECT COUNT(*) c FROM share WHERE platform='BAIDU' AND extractCode <> '' AND url LIKE '%pwd=%'"))[0] as any[]
  const lcode = (await local.query("SELECT COUNT(*) c FROM share WHERE platform='BAIDU' AND extractCode <> '' AND url LIKE '%pwd=%'"))[0] as any[]
  console.log('本地软删', ids.length, '条 → 远程已删', deletedOnRemote, '条')
  console.log('百度带码行: 本地', lcode[0].c, '· 远程', rcode[0].c)
  const status = (await remote.query('SELECT status, COUNT(*) c FROM share GROUP BY status'))[0] as any[]
  console.log('远程 status:', JSON.stringify(status))
  await local.end()
  await remote.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
