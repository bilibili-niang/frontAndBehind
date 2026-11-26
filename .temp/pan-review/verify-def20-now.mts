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
const env = parseEnv(path.join(appDir, '.env.development'))
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const rows = (await c.query('SELECT nodes, edges, updatedAt FROM workflow_definition WHERE id = 20'))[0] as any[]
  const r = rows[0]
  const nodes = typeof r.nodes === 'string' ? JSON.parse(r.nodes) : r.nodes
  const edges = typeof r.edges === 'string' ? JSON.parse(r.edges) : r.edges
  console.log('=== 生产 workflow_definition 20 当前值（updatedAt ' + r.updatedAt + '）===')
  console.log('节点:', nodes.map((n: any) => n.id + '(' + n.type + ')').join(' → '))
  console.log('连线:', edges.map((e: any) => e.source + '→' + e.target).join(' | '))
  const outNode = nodes.find((n: any) => n.type === 'output')
  console.log('out.mapping:', JSON.stringify(outNode?.config?.mapping))
  const nodeIds = new Set(nodes.map((n: any) => n.id))
  const dangling = edges.filter((e: any) => !nodeIds.has(e.source) || !nodeIds.has(e.target))
  const dead = JSON.stringify(nodes).includes('{{a.')
  console.log('终检: 悬空边=' + dangling.length + ' · a死引用=' + dead)
  // 最近执行记录
  const logs = (await c.query("SELECT DATE_FORMAT(startedAt, '%H:%i') t, status FROM cron_log WHERE jobName LIKE '%shareMaintain%' ORDER BY startedAt DESC LIMIT 3"))[0] as any[]
  console.log('最近3次执行:', logs.map((l: any) => l.t + '=' + l.status).join(' · '))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
