/**
 * 移除「无访问自动下架」——workflow_definition 20 摘除 shareOfflineExpire 节点（生产+本地镜像）
 * + 批量恢复被该规则误下架的资源（viewCount=0 且创建>30天；排除违法/去重标记）。
 * 用法：npx tsx remove-offline-expire-db.mts [--apply]   （缺省 dry-run 只统计）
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
// 恢复条件：精确匹配 offlineExpire 规则（viewCount=0 且创建超30天），排除带明确下架标记的行
const RECOVER_WHERE = [
  'status = 1', 'deletedAt IS NULL',
  'viewCount = 0', "createdAt < NOW() - INTERVAL 30 DAY",
  "(aiReviewStatus IS NULL OR aiReviewStatus <> 'offline_illegal')",
  "(aiReviewResult IS NULL OR aiReviewResult NOT LIKE '%dedupOffline%')"
].join(' AND ')

async function handleEnv(label: string, envFile: string) {
  const env = parseEnv(path.join(appDir, envFile))
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const one = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0] as any[]
  console.log('\n===== ' + label + ' (' + env.DATABASE_HOST + ':' + env.DATABASE_PORT + ') =====')

  // 1. workflow_definition 20 摘节点
  const defs = (await c.query("SELECT id, name, CAST(nodes AS CHAR) n FROM workflow_definition WHERE id = 20"))[0] as any[]
  if (!defs.length) {
    console.log('[def20] 不存在，跳过')
  } else {
    const nodes = JSON.parse(defs[0].n)
    const hit = nodes.filter((x: any) => x.type === 'shareOfflineExpire')
    console.log('[def20] 当前节点 ' + nodes.length + ' 个，含 shareOfflineExpire: ' + hit.length + ' 个')
    if (hit.length) {
      const kept = nodes.filter((x: any) => x.type !== 'shareOfflineExpire')
      if (APPLY) {
        await c.query('UPDATE workflow_definition SET nodes = ? WHERE id = 20', [JSON.stringify(kept)])
        console.log('  已移除，剩 ' + kept.length + ' 节点: ' + kept.map((x: any) => x.type).join(' → '))
      } else {
        console.log('  (dry-run) 将移除，剩: ' + kept.map((x: any) => x.type).join(' → '))
      }
    }
  }

  // 2. 数据恢复统计/执行
  const stat = await one('SELECT COUNT(*) c FROM share WHERE ' + RECOVER_WHERE) as any[]
  console.log('[恢复] 符合条件待恢复: ' + stat[0].c + ' 条')
  if (APPLY) {
    const [rs]: any[] = await c.query('UPDATE share SET status = 0, updatedAt = NOW() WHERE ' + RECOVER_WHERE)
    console.log('  已恢复上架: ' + rs.affectedRows + ' 条')
    const after = await one('SELECT SUM(status=0) on_, SUM(status=1) off_ FROM share WHERE deletedAt IS NULL') as any[]
    console.log('  恢复后分布: 上架 ' + after[0].on_ + ' / 下架 ' + after[0].off_)
  }
  await c.end()
}

async function main() {
  console.log('模式: ' + (APPLY ? 'APPLY（写库）' : 'dry-run（只统计）'))
  await handleEnv('生产', '.env.development')
  await handleEnv('本地镜像', '.env')
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
