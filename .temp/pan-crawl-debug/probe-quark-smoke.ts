/**
 * 冒烟：panShareProber 夸克探测（Step 2 验收）
 *
 * 验证点（全部用 DB 真实链接，不 mock）：
 *  1. 0d29d2cd（蝙蝠侠黑暗骑士，有提取码 xrGm，昨天被误判 INVALID）
 *     a) 传提取码 → 期望 VALID + 完整树 + share.title
 *     b) 不传提取码 → 期望 VALID + title + 无树（41008 分支，修误杀）
 *  2. linkStatus=1 的 2 条（无码分享）→ 期望 VALID + 树
 *  3. linkStatus=2 的 2 条（真实失效）→ 期望 INVALID
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/probe-quark-smoke.ts
 */

import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

import { probeShare } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panShareProber'
import type { FileTreeNode } from '../../backend/apps/crossPlatformBackend/src/schema/share/Share'

/** 树形打印（截断到每层前 5 项） */
function printTree(node: FileTreeNode, indent = 0): void {
  const pad = '  '.repeat(indent)
  const size = node.type === 'file' && node.size !== undefined ? ` (${(node.size / 1024 / 1024).toFixed(1)}MB)` : ''
  console.log(`${pad}- ${node.type === 'dir' ? '📁' : '📄'} ${node.name}${size}`)
  const children = node.children || []
  children.slice(0, 5).forEach(c => printTree(c, indent + 1))
  if (children.length > 5) console.log(`${'  '.repeat(indent + 1)}… 还有 ${children.length - 5} 项`)
}

/** 树内计数 */
function countTree(node: FileTreeNode): { files: number; dirs: number } {
  let files = node.type === 'file' ? 1 : 0
  let dirs = node.type === 'dir' ? 1 : 0
  for (const c of node.children || []) {
    const sub = countTree(c)
    files += sub.files
    dirs += sub.dirs
  }
  return { files, dirs }
}

async function main(): Promise<void> {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
  })

  // 拉测试样本：有码的 0d29d2cd + VALID 2 条 + INVALID 2 条
  const [rows]: any[] = await conn.query(`
    (SELECT id, url, extractCode, title, linkStatus FROM share WHERE platform='QUARK' AND deletedAt IS NULL AND id='0d29d2cd895d44a3a39d61467ecd6cb3')
    UNION ALL
    (SELECT id, url, extractCode, title, linkStatus FROM share WHERE platform='QUARK' AND deletedAt IS NULL AND linkStatus=1 ORDER BY createdAt DESC LIMIT 2)
    UNION ALL
    (SELECT id, url, extractCode, title, linkStatus FROM share WHERE platform='QUARK' AND deletedAt IS NULL AND linkStatus=2 AND (extractCode IS NULL OR extractCode='') ORDER BY createdAt DESC LIMIT 2)
  `)
  await conn.end()
  console.log(`拉到 ${rows.length} 个样本`)

  const withCode = rows.find(r => r.id.startsWith('0d29d2cd'))
  const valids = rows.filter(r => r.linkStatus === 1).slice(0, 2)
  const invalids = rows.filter(r => r.linkStatus === 2 && r.id !== withCode?.id).slice(0, 2)

  let pass = 0
  let fail = 0

  async function runCase(name: string, url: string, extractCode: string | null, expect: { status: number; hasTree?: boolean; hasTitle?: boolean }): Promise<void> {
    console.log(`\n========== ${name} ==========`)
    console.log(`URL: ${url}${extractCode ? `  提取码: ${extractCode}` : '  (无提取码)'}`)
    try {
      const r = await probeShare(url, { extractCode })
      const treeStat = r.tree ? countTree(r.tree) : null
      console.log(`linkStatus: ${r.linkStatus}  (期望 ${expect.status})`)
      console.log(`title: ${JSON.stringify(r.title)}`)
      console.log(`fileCount: ${r.fileCount}  totalSize: ${r.totalSize}  truncated: ${r.truncated}  耗时: ${r.elapsedMs}ms`)
      console.log(`reason: ${r.reason}`)
      if (r.tree) {
        console.log(`树统计: ${treeStat!.dirs} 目录 / ${treeStat!.files} 文件`)
        printTree(r.tree)
      } else {
        console.log('树: (null)')
      }
      // 断言
      const checks: Array<[boolean, string]> = [
        [r.linkStatus === expect.status, `linkStatus ${r.linkStatus}===${expect.status}`],
        [expect.hasTree === undefined || !!r.tree === expect.hasTree, `hasTree ${!!r.tree}===${expect.hasTree}`],
        [expect.hasTitle === undefined || (expect.hasTitle ? !!r.title : !r.title), `hasTitle ${!!r.title}===${expect.hasTitle}`],
      ]
      const failed = checks.filter(([ok]) => !ok)
      if (failed.length === 0) { console.log('✅ PASS'); pass++ } else { console.log(`❌ FAIL: ${failed.map(([, m]) => m).join(', ')}`); fail++ }
    } catch (e: any) {
      console.log(`❌ 异常: ${e?.message || e}`)
      fail++
    }
    await new Promise(r2 => setTimeout(r2, 800))
  }

  if (withCode) {
    await runCase('Case 1a: 有提取码分享（昨误判 INVALID）→ 传码', withCode.url, withCode.extractCode, { status: 1, hasTree: true })
    await runCase('Case 1b: 有提取码分享 → 不传码（41008 分支）', withCode.url, null, { status: 1, hasTree: false, hasTitle: true })
  }
  for (const [i, v] of valids.entries()) {
    await runCase(`Case 2${i + 1}: 无码有效分享`, v.url, null, { status: 1, hasTree: true })
  }
  for (const [i, inv] of invalids.entries()) {
    await runCase(`Case 3${i + 1}: 真实失效分享`, inv.url, null, { status: 2 })
  }

  console.log(`\n========== 汇总: ${pass} PASS / ${fail} FAIL ==========`)
  if (fail > 0) process.exitCode = 1
}

main().catch(e => {
  console.error('冒烟脚本失败:', e?.message || e)
  process.exitCode = 1
})
