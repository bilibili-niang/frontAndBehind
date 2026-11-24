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
async function main() {
  const local = await mysql2.createConnection({ host: localCfg.DATABASE_HOST, port: Number(localCfg.DATABASE_PORT), user: localCfg.USER_NAME, password: localCfg.DATABASE_PASSWORD, database: localCfg.DATABASE_NAME, dateStrings: true })
  const remote = await mysql2.createConnection({ host: remoteCfg.DATABASE_HOST, port: Number(remoteCfg.DATABASE_PORT), user: remoteCfg.USER_NAME, password: remoteCfg.DATABASE_PASSWORD, database: remoteCfg.DATABASE_NAME, dateStrings: true })
  const lq = async (sql: string, vals?: any[]) => (await local.query(sql, vals))[0]
  const rq = async (sql: string, vals?: any[]) => (await remote.query(sql, vals))[0]
  console.log('模式:', APPLY ? 'APPLY（写远程）' : '预览（--apply 才写）')

  // 1. 提取码回补（828）
  const codeRows = await lq("SELECT id, url, extractCode FROM share WHERE deletedAt IS NULL AND platform='BAIDU' AND extractCode <> '' AND url LIKE '%pwd=%'") as any[]
  let codeMatch = 0, codePatchable = 0
  for (const r of codeRows) {
    const urlCode = r.url.match(/[?&](?:pwd|p)=([0-9a-zA-Z]{4})(?=&|$)/i)?.[1]
    if (urlCode && urlCode === r.extractCode) {
      codeMatch++
      const dst = await rq('SELECT extractCode FROM share WHERE id = ?', [r.id]) as any[]
      if (dst[0] && (dst[0].extractCode === null || dst[0].extractCode === '')) codePatchable++
    }
  }
  console.log('[1] 提取码: 本地回补行 ' + codeRows.length + ' · 码与URL一致 ' + codeMatch + ' · 远程待补 ' + codePatchable)
  if (APPLY) {
    let n = 0
    for (const r of codeRows) {
      const urlCode = r.url.match(/[?&](?:pwd|p)=([0-9a-zA-Z]{4})(?=&|$)/i)?.[1]
      if (urlCode !== r.extractCode) continue
      const [rs]: any[] = await remote.query('UPDATE share SET extractCode = ?, updatedAt = NOW() WHERE id = ? AND (extractCode IS NULL OR extractCode = ?)', [r.extractCode, r.id, ''])
      n += rs.affectedRows
    }
    console.log('    远程已补码:', n)
  }

  // 2. 死链软删（170）
  const delRows = await lq('SELECT id FROM share WHERE deletedAt IS NOT NULL') as any[]
  let delPatchable = 0
  for (const r of delRows) {
    const dst = await rq('SELECT deletedAt FROM share WHERE id = ?', [r.id]) as any[]
    if (dst[0] && dst[0].deletedAt === null) delPatchable++
  }
  console.log('[2] 死链软删: 本地已删 ' + delRows.length + ' · 远程待删 ' + delPatchable)
  if (APPLY) {
    let n = 0
    for (const r of delRows) {
      const [rs]: any[] = await remote.query('UPDATE share SET deletedAt = COALESCE(deletedAt, NOW()), updatedAt = NOW() WHERE id = ? AND deletedAt IS NULL', [r.id])
      n += rs.affectedRows
    }
    console.log('    远程已软删:', n)
  }

  // 3. 今天新建的树（43）
  const treeRows = await lq("SELECT id, fileTree FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.probedAt')) >= '2026-11-24 13:50'") as any[]
  let treePatchable = 0
  for (const r of treeRows) {
    const dst = await rq("SELECT (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.probedAt') < '2026-11-24 13:50') older FROM share WHERE id = ?", [r.id]) as any[]
    if (dst[0] && dst[0].older) treePatchable++
  }
  console.log('[3] 新建树: 本地 ' + treeRows.length + ' · 远程待写 ' + treePatchable)
  if (APPLY) {
    let n = 0
    for (const r of treeRows) {
      const [rs]: any[] = await remote.query("UPDATE share SET fileTree = ?, updatedAt = NOW() WHERE id = ? AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.probedAt') < '2026-11-24 13:50')", [r.fileTree, r.id])
      n += rs.affectedRows
    }
    console.log('    远程已写树:', n)
  }

  // 4. 人工审查结论（7）
  const revRows = await lq("SELECT id, aiReviewStatus, aiReviewResult FROM share WHERE aiReviewedAt >= '2026-11-24 13:50' AND aiReviewStatus IS NOT NULL") as any[]
  let revPatchable = 0
  for (const r of revRows) {
    const dst = await rq('SELECT aiReviewStatus FROM share WHERE id = ?', [r.id]) as any[]
    if (dst[0] && dst[0].aiReviewStatus === null) revPatchable++
  }
  console.log('[4] 审查结论: 本地 ' + revRows.length + ' · 远程待写 ' + revPatchable)
  if (APPLY) {
    let n = 0
    for (const r of revRows) {
      const [rs]: any[] = await remote.query('UPDATE share SET aiReviewStatus = ?, aiReviewResult = ?, aiReviewedAt = NOW(), updatedAt = NOW() WHERE id = ? AND aiReviewStatus IS NULL', [r.aiReviewStatus, r.aiReviewResult, r.id])
      n += rs.affectedRows
    }
    console.log('    远程已写审查:', n)
  }

  if (!APPLY) console.log('\n（未写远程。确认无误后加 --apply 执行）')
  await local.end()
  await remote.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
