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
async function dump(label: string, envFile: string) {
  const env = parseEnv(path.join(appDir, envFile))
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const rows = (await c.query('SELECT nodes, edges FROM workflow_definition WHERE id = 20'))[0] as any[]
  if (!rows.length) { console.log('[' + label + '] def20 不存在'); await c.end(); return }
  const r = rows[0]
  const nodes = typeof r.nodes === 'string' ? JSON.parse(r.nodes) : r.nodes
  const edges = typeof r.edges === 'string' ? JSON.parse(r.edges) : r.edges
  console.log('\n===== ' + label + ' =====')
  console.log('nodes(' + nodes.length + '):')
  nodes.forEach((n: any) => console.log('  ' + JSON.stringify(n)))
  console.log('edges(' + edges.length + '):')
  edges.forEach((e: any) => console.log('  ' + JSON.stringify(e)))
  await c.end()
}
async function main() {
  await dump('生产', '.env.development')
  await dump('本地镜像', '.env')
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
