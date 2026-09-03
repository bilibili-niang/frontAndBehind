/**
 * 存量回填：QUARK/ALIYUN share 行内容级探测（Step 8）
 *
 * 对存量行跑 probeShare（带 extractCode 解锁 + 阿里 API 救回）：
 *   - title 重决策（realTitle/树名 含搜索词则信，否则保持；已修好的不动）
 *   - linkStatus/linkCheckReason/linkCheckedAt 刷新（修正昨天误杀的"需提取码→INVALID"）
 *   - fileTree 回填（能抓到树的行）
 * 范围：platform IN (QUARK, ALIYUN) AND deletedAt IS NULL（百度无增益跳过，见 Step 7 决策）
 *
 * 用法：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/backfill-share-tree.ts                    # dry-run（默认）
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/backfill-share-tree.ts --apply            # 真写库
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/backfill-share-tree.ts --apply --limit 10
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

import { probeShare, decideShareTitle } from '../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panShareProber'
import type { FileTreeColumn } from '../backend/apps/crossPlatformBackend/src/schema/share/Share'

const APPLY = process.argv.includes('--apply')
const LIMIT = Number(process.argv.find((_, i, a) => a[i] === '--limit' && a[i + 1]) !== undefined ? process.argv[process.argv.indexOf('--limit') + 1] : 9999)
const INTERVAL_MS = 1200 // 逐条间隔，防 429

const ts = () => new Date().toISOString().slice(11, 23)
const log = (lvl: string, msg: string) => console.log(`[${ts()}] [${lvl}] ${msg}`)

interface Row {
  id: string; url: string; title: string; searchQuery: string | null
  extractCode: string | null; platform: string; linkStatus: number
}

async function main(): Promise<void> {
  log('INFO', `mode=${APPLY ? 'APPLY' : 'DRY-RUN'} limit=${LIMIT}`)
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })

  const [rows]: any[] = await conn.query(
    `SELECT id, url, title, searchQuery, extractCode, platform, linkStatus FROM share
      WHERE platform IN ('QUARK','ALIYUN') AND deletedAt IS NULL
      ORDER BY platform, createdAt DESC LIMIT ?`, [LIMIT])
  log('INFO', `目标 ${rows.length} 行（QUARK/ALIYUN）`)

  const report = { total: rows.length, titleChanged: 0, titleKept: 0, statusFlipped: 0, treeFilled: 0, errored: 0, invalid: 0, valid: 0 }
  const updates: Array<{ id: string; set: Record<string, any> }> = []

  for (const [i, row] of (rows as Row[]).entries()) {
    const tag = `[${i + 1}/${rows.length}] ${row.platform} ${row.id.slice(0, 8)}…`
    try {
      const probed = await probeShare(row.url, { extractCode: row.extractCode, fetchTree: true })
      if (!probed) { log('WARN', `${tag} probe 返回 null（未接入？），跳过`); continue }

      if (probed.linkStatus === 1) report.valid++
      if (probed.linkStatus === 2) report.invalid++

      // 标题决策（currentTitle 传入以保持已修好的值）
      const treeRootNames = probed.tree ? [probed.tree.name, ...(probed.tree.children || []).map(c => c.name)] : []
      const decision = decideShareTitle({
        searchQuery: row.searchQuery, realTitle: probed.title, treeRootNames, currentTitle: row.title,
      })
      const newTitle = decision.title || row.title
      const titleDiff = newTitle !== row.title

      const set: Record<string, any> = {
        linkStatus: probed.linkStatus,
        linkCheckReason: `[title:${decision.source}] ${probed.reason}`.slice(0, 255),
        linkCheckedAt: new Date(),
      }
      if (titleDiff) { set.title = newTitle; report.titleChanged++ } else report.titleKept++
      if (probed.linkStatus !== row.linkStatus) report.statusFlipped++
      if (probed.tree) {
        const ft: FileTreeColumn = {
          version: 1, tree: probed.tree, fileCount: probed.fileCount,
          totalSize: probed.totalSize, probedAt: new Date().toISOString(), truncated: probed.truncated,
        }
        set.fileTree = JSON.stringify(ft)
        report.treeFilled++
      }
      updates.push({ id: row.id, set })
      log('INFO', `${tag} ${probed.linkStatus === 1 ? 'VALID' : probed.linkStatus === 2 ? 'INVALID' : 'ERROR'}${titleDiff ? ` title "${row.title}"→"${newTitle}"` : ''} tree=${probed.tree ? 'Y' : '-'} (${decision.source})`)
    } catch (e: any) {
      report.errored++
      log('ERROR', `${tag} probe 异常: ${e?.message || e}`)
    }
    if (i < rows.length - 1) await new Promise(r => setTimeout(r, INTERVAL_MS))
  }

  if (APPLY) {
    log('INFO', `写库 ${updates.length} 行…`)
    let written = 0, failed = 0
    for (const u of updates) {
      try {
        const keys = Object.keys(u.set).map(k => `\`${k}\` = ?`).join(', ')
        const vals = Object.values(u.set)
        await conn.query(`UPDATE share SET ${keys} WHERE id = ?`, [...vals, u.id])
        written++
      } catch (e: any) {
        failed++
        log('ERROR', `写库失败 ${u.id.slice(0, 8)}…: ${e?.message}`)
      }
    }
    log('INFO', `写库完成: ${written} 成功 / ${failed} 失败`)
  } else {
    log('INFO', `DRY-RUN：未写库（${updates.length} 条计划更新）`)
  }

  console.log(`\n========== 汇总 ==========`)
  console.table(report)
  await conn.end()
}

main().catch(e => { console.error('回填失败:', e?.message || e); process.exitCode = 1 })
