/**
 * 阿里 probeShare 验收冒烟（Step 6 验收）
 *
 * 用 DB 真实链接验证 probeShare 的 ALIYUN 分支：
 *  1. 有效分享（凡人修仙传）→ VALID + title + 树（单文件）
 *  2. 失效分享（ShareLink.Cancelled）→ INVALID
 *  3. 全部 13 条阿里存量 → 无一 ERROR 误杀（INVALID 只允许真实 Cancelled）
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/probe-aliyun-final.ts
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

import { probeShare } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panShareProber'
import type { FileTreeNode } from '../../backend/apps/crossPlatformBackend/src/schema/share/Share'

function printTree(node: FileTreeNode, indent = 0): void {
  const pad = '  '.repeat(indent)
  const size = node.type === 'file' && node.size !== undefined ? ` (${(node.size / 1048576).toFixed(1)}MB)` : ''
  console.log(`${pad}- ${node.type === 'dir' ? '📁' : '📄'} ${node.name}${size}`)
  const children = node.children || []
  children.slice(0, 5).forEach(c => printTree(c, indent + 1))
  if (children.length > 5) console.log(`${'  '.repeat(indent + 1)}… 还有 ${children.length - 5} 项`)
}

async function main(): Promise<void> {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })
  const [rows]: any[] = await conn.query("SELECT id, url, extractCode, title, linkStatus FROM share WHERE platform='ALIYUN' AND deletedAt IS NULL ORDER BY createdAt DESC LIMIT 13")
  await conn.end()
  console.log(`拉到 ${rows.length} 条阿里链接`)

  let valid = 0, invalid = 0, error = 0
  for (const [i, row] of rows.entries()) {
    console.log(`\n[${i + 1}/${rows.length}] ${row.url}（码=${row.extractCode || '无'} DB标记=${row.linkStatus}）`)
    try {
      const r = await probeShare(row.url, { extractCode: row.extractCode, fetchTree: true })
      const mark = r.linkStatus === 1 ? 'VALID' : r.linkStatus === 2 ? 'INVALID' : 'ERROR'
      if (r.linkStatus === 1) valid++; else if (r.linkStatus === 2) invalid++; else error++
      console.log(`  → ${mark} title=${JSON.stringify(r.title)?.slice(0, 60)} fileCount=${r.fileCount} truncated=${r.truncated} 耗时=${r.elapsedMs}ms`)
      console.log(`    reason: ${r.reason}`)
      if (r.tree) printTree(r.tree, 2)
    } catch (e: any) {
      error++
      console.log(`  → 异常: ${e?.message || e}`)
    }
    await new Promise(r2 => setTimeout(r2, 800))
  }

  console.log(`\n========== 汇总: VALID ${valid} / INVALID ${invalid} / ERROR ${error}（共 ${rows.length}）==========`)
}

main().catch(e => { console.error('冒烟失败:', e?.message || e); process.exitCode = 1 })
