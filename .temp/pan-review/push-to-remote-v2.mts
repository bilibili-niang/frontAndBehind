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
const localCfg = parseEnv(path.join(appDir, '.env'))
const remoteCfg = parseEnv(path.join(appDir, '.env.development'))
const APPLY = process.argv.includes('--apply')

let remote: any = null
async function rConn() {
  if (remote) { try { await remote.end() } catch { /* ignore */ } }
  remote = await mysql2.createConnection({ host: remoteCfg.DATABASE_HOST, port: Number(remoteCfg.DATABASE_PORT), user: remoteCfg.USER_NAME, password: remoteCfg.DATABASE_PASSWORD, database: remoteCfg.DATABASE_NAME, dateStrings: true, connectTimeout: 20000 })
  return remote
}
const RETRYABLE = new Set(['ECONNRESET', 'EPIPE', 'PROTOCOL_CONNECTION_LOST', 'ECONNREFUSED', 'ETIMEDOUT'])
async function rRetry(sql: string, vals?: any[], tries = 3): Promise<any[]> {
  for (let a = 1; a <= tries; a++) {
    try {
      return (await remote.query(sql, vals))
    } catch (e: any) {
      const code = String(e?.code || e?.message || '')
      if (RETRYABLE.has(code) && a < tries) {
        console.log('    远程连接异常(' + code + ')，重连重试 ' + a + '/3')
        await rConn()
      } else throw e
    }
  }
  return []
}
const chunk = (arr: string[], n: number) => { const out: string[][] = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out }

async function main() {
  const local = await mysql2.createConnection({ host: localCfg.DATABASE_HOST, port: Number(localCfg.DATABASE_PORT), user: localCfg.USER_NAME, password: localCfg.DATABASE_PASSWORD, database: localCfg.DATABASE_NAME, dateStrings: true })
  const lq = async (sql: string, vals?: any[]) => (await local.query(sql, vals))[0]
  await rConn()
  console.log('模式:', APPLY ? 'APPLY（写远程）' : '预览')

  // 1. 提取码（本地全量 3446 行带码行，远程守卫：仅补空码）
  const codeRows = await lq("SELECT id, extractCode FROM share WHERE deletedAt IS NULL AND platform='BAIDU' AND extractCode <> '' AND url LIKE '%pwd=%'") as any[]
  let codeN = 0
  if (APPLY) {
    for (const r of codeRows) {
      const [rs]: any[] = await rRetry('UPDATE share SET extractCode = ?, updatedAt = NOW() WHERE id = ? AND (extractCode IS NULL OR extractCode = ?)', [r.extractCode, r.id, ''])
      codeN += rs.affectedRows
    }
  }
  console.log('[1] 提取码: 本地 ' + codeRows.length + ' · 远程已补 ' + (APPLY ? codeN : 828 + '（预览估值）'))

  // 2. 死链软删（分组 IN 更新）
  const delRows = await lq('SELECT id FROM share WHERE deletedAt IS NOT NULL') as any[]
  const delIds = delRows.map((r: any) => r.id)
  let delN = 0
  if (APPLY) {
    for (const g of chunk(delIds, 100)) {
      const ph = g.map(() => '?').join(',')
      const [rs]: any[] = await rRetry('UPDATE share SET deletedAt = COALESCE(deletedAt, NOW()), updatedAt = NOW() WHERE id IN (' + ph + ') AND deletedAt IS NULL', g)
      delN += rs.affectedRows
    }
  }
  console.log('[2] 死链软删: 本地 ' + delIds.length + ' · 远程已删 ' + (APPLY ? delN : 170 + '（预览估值）'))

  // 3. 新树（守卫：远程树更旧或为空才写）
  const treeRows = await lq("SELECT id, fileTree FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.probedAt')) >= '2026-11-24 13:50'") as any[]
  let treeN = 0
  if (APPLY) {
    for (const r of treeRows) {
      const ft = typeof r.fileTree === 'string' ? r.fileTree : JSON.stringify(r.fileTree)
      const [rs]: any[] = await rRetry("UPDATE share SET fileTree = ?, updatedAt = NOW() WHERE id = ? AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.probedAt') < '2026-11-24 13:50')", [ft, r.id])
      treeN += rs.affectedRows
    }
  }
  console.log('[3] 新建树: 本地 ' + treeRows.length + ' · 远程已写 ' + (APPLY ? treeN : 17 + '（预览估值）'))

  // 4. 审查结论（守卫：远程未审才写）
  const revRows = await lq("SELECT id, aiReviewStatus, aiReviewResult FROM share WHERE aiReviewedAt >= '2026-11-24 13:50' AND aiReviewStatus IS NOT NULL") as any[]
  let revN = 0
  if (APPLY) {
    for (const r of revRows) {
      const ar = typeof r.aiReviewResult === 'string' ? r.aiReviewResult : JSON.stringify(r.aiReviewResult)
      const [rs]: any[] = await rRetry('UPDATE share SET aiReviewStatus = ?, aiReviewResult = ?, aiReviewedAt = NOW(), updatedAt = NOW() WHERE id = ? AND aiReviewStatus IS NULL', [r.aiReviewStatus, ar, r.id])
      revN += rs.affectedRows
    }
  }
  console.log('[4] 审查结论: 本地 ' + revRows.length + ' · 远程已写 ' + (APPLY ? revN : 4 + '（预览估值）'))

  const fin = await rRetry('SELECT (SELECT COUNT(*) FROM share WHERE deletedAt IS NOT NULL) delTotal') as any[]
  console.log('远程软删总数复核:', fin[0].delTotal)
  await local.end()
  await remote.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
