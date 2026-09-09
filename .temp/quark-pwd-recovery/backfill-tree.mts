/**
 * 夸克无树资源补树：用项目正式探测入口 probeShare（带码、fetchTree:true）重新探测，
 * 树拿到即回填 share.fileTree——与 persistResource 落库结构完全一致（version:1）。
 *
 * 前置：recover-quark.mts 已把找回的码回填 extractCode；本脚本同时验证该码在
 * 完整探测链路（token→stoken→递归建树）中真实可用，闭环"没有资源文件树"问题。
 *
 * 运行：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/quark-pwd-recovery/backfill-tree.mts
 */
import path from 'node:path'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

// 项目正式探测入口（与 PanCrawlService.persistResource 同一函数）
import { probeShare } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/index'

const ROW_INTERVAL_MS = 1500
const OUT_FILE = path.resolve(__dirname, `backfill-tree-report-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12)}.json`)

const ts = () => new Date().toISOString().slice(11, 23)
const log = (lvl: string, msg: string) => console.log(`[${ts()}] [${lvl}] ${msg}`)

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })

  // 目标：夸克 + 无树 + 活着（有码带码建树；无码的分享本身免码，直接建树）
  const NOTREE = `(fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') IS NULL)`
  const [rows]: any[] = await conn.query(
    `SELECT id, title, url, extractCode FROM share
      WHERE deletedAt IS NULL AND platform = 'QUARK' AND ${NOTREE}
        AND linkStatus = 1
      ORDER BY updatedAt DESC`)
  log('INFO', `目标集 ${rows.length} 条（夸克/无树/有码/活链）`)

  const results: any[] = []
  let filled = 0

  for (const [i, row] of rows.entries()) {
    const code = row.extractCode ? String(row.extractCode).trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null : null
    log('INFO', `[${i + 1}/${rows.length}] ${row.id.slice(0, 8)} "${String(row.title).slice(0, 30)}" 码=${code}`)
    const item: any = { id: row.id, title: row.title, url: row.url, extractCode: code }

    try {
      const probed = await probeShare(row.url, { extractCode: code, fetchTree: true })
      item.linkStatus = probed.linkStatus
      item.reason = probed.reason
      item.fileCount = probed.fileCount
      item.totalSize = probed.totalSize
      item.truncated = probed.truncated

      if (probed.tree) {
        const fileTree = {
          version: 1,
          tree: probed.tree,
          fileCount: probed.fileCount,
          totalSize: probed.totalSize,
          probedAt: new Date().toISOString(),
          truncated: probed.truncated
        }
        const [upd]: any = await conn.query(
          `UPDATE share SET fileTree = ? WHERE id = ? AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') IS NULL)`,
          [JSON.stringify(fileTree), row.id])
        item.updated = upd.affectedRows > 0
        item.treeTop = (probed.tree.children || []).slice(0, 5).map((c: any) => `${c.type === 'dir' ? '[D]' : '[F]'} ${c.name}`)
        if (item.updated) filled++
        log(item.updated ? 'OK' : 'WARN', `  建树成功 fileCount=${probed.fileCount} 回填 affectedRows=${upd.affectedRows} | 顶层: ${item.treeTop.join(' ; ')}`)
      } else {
        item.updated = false
        log('WARN', `  未建树：status=${probed.linkStatus} ${probed.reason}`)
      }
    } catch (e: any) {
      item.updated = false
      item.error = String(e?.message || e)
      log('ERROR', `  探测异常: ${item.error}`)
    }

    results.push(item)
    if (i < rows.length - 1) await new Promise(r => setTimeout(r, ROW_INTERVAL_MS))
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    filled,
    results,
  }
  writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2), 'utf8')
  console.log(`\n=== 汇总 ===\n处理 ${summary.total} 条 | 补树回填 ${filled} 条\n报告: ${OUT_FILE}`)

  await conn.end()
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
