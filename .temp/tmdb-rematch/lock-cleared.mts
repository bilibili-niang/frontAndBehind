/**
 * lock-cleared.mts: 54 条 clear 类的 manualMatch 置 1
 * 直接 SQL（不走 unbind 接口，因为 unbind 语义是「解锁」）
 *
 * 运行（backend/apps/crossPlatformBackend 下）：
 *   npx tsx ../../../.temp/tmdb-rematch/lock-cleared.mts
 */
import { createRequire } from 'module'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'))
const mysql = appRequire('mysql2/promise')

const DSN = { host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' }
const EXEC_LOG = path.join(__dirname, 'lock-exec.json')

async function main() {
  const execLog: any[] = JSON.parse(fs.readFileSync(path.join(__dirname, 'apply-exec.json'), 'utf8'))
  const ids = execLog.filter(x => x.action === 'clear').map(x => x.id)
  console.log(`待锁 ${ids.length} 条`)

  const conn = await mysql.createConnection(DSN)
  const [before] = await conn.query('SELECT COUNT(*) AS c FROM share WHERE deletedAt IS NULL AND manualMatch = 1')
  console.log('操作前 manualMatch=1:', before[0].c)

  const [result] = await conn.query(
    'UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id IN (?) AND deletedAt IS NULL',
    [ids]
  )
  console.log('UPDATE 影响行数:', (result as any).affectedRows)

  const [after] = await conn.query('SELECT COUNT(*) AS c FROM share WHERE deletedAt IS NULL AND manualMatch = 1')
  console.log('操作后 manualMatch=1:', after[0].c)

  // 抽样 5 条复核
  const [sample] = await conn.query(
    'SELECT id, title, manualMatch, JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, "$.tmdbId")) AS mid FROM share WHERE id IN (?) LIMIT 5',
    [ids.slice(0, 5)]
  )
  console.log('\n=== 抽样复核 ===')
  console.log(JSON.stringify(sample, null, 1))

  fs.writeFileSync(EXEC_LOG, JSON.stringify({ locked: ids.length, before: before[0].c, after: after[0].c, affected: (result as any).affectedRows }, null, 2))
  await conn.end()
}
main().catch(e => { console.error('❌', e?.message || e); process.exit(1) })
