/**
 * 修复 def20：摘节点 a 后的两处遗留——
 * 1. edges 悬空边（e-start-a / e-a-b 端点已删）→ 删悬空 + 补 e-start-b 保持连通
 * 2. out 节点 mapping 引用已删节点 a（{{a.count}}）→ 去掉该行
 * 用法：fix-def20-edges.mts [--apply]（缺省 dry-run）
 */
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
const APPLY = process.argv.includes('--apply')

async function fixEnv(label: string, envFile: string) {
  const env = parseEnv(path.join(appDir, envFile))
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const rows = (await c.query('SELECT nodes, edges FROM workflow_definition WHERE id = 20'))[0] as any[]
  if (!rows.length) { console.log('[' + label + '] def20 不存在'); await c.end(); return }
  const r = rows[0]
  const nodes = typeof r.nodes === 'string' ? JSON.parse(r.nodes) : JSON.parse(JSON.stringify(r.nodes))
  const edges = typeof r.edges === 'string' ? JSON.parse(r.edges) : JSON.parse(JSON.stringify(r.edges))
  console.log('\n===== ' + label + ' =====')

  const nodeIds = new Set(nodes.map((n: any) => n.id))
  const kept = edges.filter((e: any) => nodeIds.has(e.source) && nodeIds.has(e.target))
  const dropped = edges.filter((e: any) => !nodeIds.has(e.source) || !nodeIds.has(e.target))
  console.log('[边] 保留 ' + kept.length + ': ' + kept.map((e: any) => e.id).join(', '))
  console.log('[边] 丢弃悬空 ' + dropped.length + ': ' + dropped.map((e: any) => e.id).join(', '))
  // start → b 连通（格式照抄现有边 {id, source, target}）
  const hasStartB = kept.some((e: any) => e.source === 'start' && e.target === 'b')
  if (!hasStartB) kept.unshift({ id: 'e-start-b', source: 'start', target: 'b' })
  console.log('[边] 修复后 ' + kept.length + ': ' + kept.map((e: any) => e.id).join(', '))

  // mapping 去掉已删节点 a 的引用
  for (const n of nodes) {
    if (n.type === 'output' && n.config && typeof n.config.mapping === 'string' && n.config.mapping.includes('{{a.')) {
      const before = n.config.mapping
      const after = before.split('\n').filter((line: string) => !line.includes('{{a.')).join('\n')
      console.log('[mapping] ' + before.replace(/\n/g, ' ⏎ ') + '  →  ' + after.replace(/\n/g, ' ⏎ '))
      n.config.mapping = after
    }
  }
  // 终检：所有边端点存在 + mapping 无死引用
  const badEdge = kept.filter((e: any) => !nodeIds.has(e.source) || !nodeIds.has(e.target))
  const deadRef = JSON.stringify(nodes).match(/\{\{a\./g)
  console.log('[终检] 悬空边: ' + badEdge.length + ' · mapping 死引用: ' + (deadRef ? deadRef.length : 0))

  if (APPLY) {
    await c.query('UPDATE workflow_definition SET nodes = ?, edges = ?, updatedAt = NOW() WHERE id = 20', [JSON.stringify(nodes), JSON.stringify(kept)])
    console.log('  已写入 ✓')
    // 读回验证
    const back = (await c.query('SELECT nodes, edges FROM workflow_definition WHERE id = 20'))[0] as any[]
    const bn = typeof back[0].nodes === 'string' ? JSON.parse(back[0].nodes) : back[0].nodes
    const be = typeof back[0].edges === 'string' ? JSON.parse(back[0].edges) : back[0].edges
    const ids = new Set(bn.map((n: any) => n.id))
    const dangling = be.filter((e: any) => !ids.has(e.source) || !ids.has(e.target))
    const dead = JSON.stringify(bn).match(/\{\{a\./g)
    console.log('  读回: nodes=' + bn.length + ' edges=' + be.length + ' 悬空=' + dangling.length + ' 死引用=' + (dead ? dead.length : 0) + (dangling.length === 0 && !dead ? ' ✓' : ' ✗'))
    console.log('  链路: ' + be.map((e: any) => e.source + '→' + e.target).join(' | '))
  } else {
    console.log('  (dry-run)')
  }
  await c.end()
}
async function main() {
  console.log('模式: ' + (APPLY ? 'APPLY' : 'dry-run'))
  await fixEnv('生产', '.env.development')
  await fixEnv('本地镜像', '.env')
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
