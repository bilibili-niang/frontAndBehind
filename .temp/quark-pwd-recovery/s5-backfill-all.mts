/**
 * S5 存量补探测回血（FR-1/Q6）：对「活链 + 无文件树」的 crawl 资源批量重探，
 * 用项目正式入口 verifyPanLink(fetchTree:true)——自动带码探测（有码带码/无码空跑），
 * 探到树回写 fileTree + 刷新 linkStatus（与 ShareLinkCheckService 同构）。
 * 失效链（linkStatus=2）跳过（探测无意义）。
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

import { verifyPanLink } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panLinkChecker'

const ROW_INTERVAL_MS = 1500
const OUT_FILE = path.resolve(__dirname, `s5-report-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12)}.json`)
const log = (lvl: string, msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] [${lvl}] ${msg}`)

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const HAS_TREE = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)`
  const [rows]: any = await conn.query(`
    SELECT id, title, url, platform, extractCode, linkStatus FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl' AND linkStatus = 1 AND NOT ${HAS_TREE}`)
  log(`INFO`, `S5 目标集 ${rows.length} 条（活链无树）`)

  const results: any[] = []
  let filled = 0
  for (const [i, row] of rows.entries()) {
    const code = row.extractCode ? String(row.extractCode).trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null : null
    log('INFO', `[${i + 1}/${rows.length}] ${row.platform} "${String(row.title).slice(0, 26)}" 码=${code ?? '无'}`)
    try {
      const result = await verifyPanLink(row.url, { extractCode: code, fetchTree: true })
      const item: any = { id: row.id, platform: row.platform, linkStatus: result.linkStatus, gotTree: !!result.tree }
      if (result.tree) {
        const fileTree = {
          version: 1, tree: result.tree, fileCount: result.fileCount ?? null,
          totalSize: result.totalSize ?? null, probedAt: new Date().toISOString(), truncated: result.truncated ?? false
        }
        await conn.query(
          `UPDATE share SET fileTree = ?, linkCheckReason = ? WHERE id = ? AND (fileTree IS NULL OR JSON_EXTRACT(fileTree,'$.tree') IS NULL)`,
          [JSON.stringify(fileTree), `S5 补探测建树成功 ${result.reason.slice(0, 100)}`.slice(0, 255), row.id])
        filled++
        item.updated = true
        log('OK', `  建树成功 fileCount=${result.fileCount}`)
      } else {
        // 没探到树：仅刷新健康状态（失效判定如实更新，防后续误信）
        await conn.query(`UPDATE share SET linkStatus = ?, linkCheckedAt = NOW(), linkCheckReason = ? WHERE id = ?`,
          [result.linkStatus, result.reason.slice(0, 255), row.id])
        item.updated = false
        log('WARN', `  无树 status=${result.linkStatus} ${String(result.reason).slice(0, 60)}`)
      }
      results.push(item)
    } catch (e: any) {
      log('ERROR', `  异常 ${e?.message}`)
      results.push({ id: row.id, error: String(e?.message || e) })
    }
    if (i < rows.length - 1) await new Promise(r => setTimeout(r, ROW_INTERVAL_MS))
  }

  require('node:fs').writeFileSync(OUT_FILE, JSON.stringify({ total: results.length, filled, results }, null, 2))
  console.log(`\n=== S5 汇总 ===\n处理 ${results.length} 条 | 补树回填 ${filled} 条\n报告: ${OUT_FILE}`)
  await conn.end()
}
main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
