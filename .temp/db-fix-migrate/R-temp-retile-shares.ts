/**
 * 存量爬取记录 标题/TMDB 回填脚本（一次性运维工具，不进工程代码）
 *
 * 背景：2026-09-05 修复百度内容探测缺失导致的批量错配——
 * 旧链路对百度只有 HTML 文案验活（"输入提取码"即算有效），标题落到搜索词，
 * TMDB 再拿搜索词查询 → "钢铁森林"被记成"森中有林"、"归来"→"千金归来" 等。
 * 本次：panShareProber 接入百度 verify→randsk→分享页 title/树 后，重跑存量：
 *   probe(带码) → matchTitle(tree/realTitle/fallback) → 采信则更新 title+tmdbMeta
 *
 * 用法：cd backend/apps/crossPlatformBackend
 *   cross-env NODE_ENV=development dotenv -e .env -- tsx ../../.temp/retile-shares.mts [--dry] [--limit=50]
 */
import { createRequire } from 'node:module'
import { matchTitle } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher'
import { probeShare } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panShareProber'
import type { FileTreeNode } from '../../backend/apps/crossPlatformBackend/src/schema/share/Share'

// 脚本在 .temp/（workspace 外），从后端 app 目录解析 mysql2
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = require('mysql2/promise')

const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const limitArg = args.find(a => a.startsWith('--limit='))
const LIMIT = limitArg ? Number(limitArg.split('=')[1]) : 30
const idArg = args.find(a => a.startsWith('--id='))?.slice(5)

const main = async () => {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
  })
  const whereId = idArg ? `AND id='${idArg}'` : ''
  const rows = (await conn.query(
    `SELECT id, title, url, platform, extractCode, searchQuery FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl'
     ${whereId}
     ORDER BY createdAt DESC LIMIT ${LIMIT}`
  ))[0] as any[]

  let adopted = 0
  let skipped = 0
  let failed = 0
  for (const row of rows as any[]) {
    const extractCode = row.extractCode || null
    let probedTitle: string | null = null
    let tree: FileTreeNode | null = null
    try {
      const probed = await probeShare(row.url, { extractCode, fetchTree: true })
      if (probed && probed.linkStatus === 1) {
        probedTitle = probed.title
        tree = probed.tree
      }
    } catch (e: any) {
      console.log(`[probe-fail] ${row.id.slice(0, 8)} ${row.platform} ${row.title} -> ${e.message?.slice(0, 60)}`)
    }
    if (!probedTitle && !tree) {
      skipped++
      continue
    }
    const matched = await matchTitle({
      tree,
      realTitle: probedTitle,
      fallbackTitle: row.searchQuery || row.title || '',
    })
    if (matched?.matched && matched.meta && matched.finalTitle) {
      const sameTitle = matched.finalTitle === row.title
      console.log(`[adopt] ${row.id.slice(0, 8)} "${row.title}" -> "${matched.finalTitle}" basis=${matched.basis} sim=${matched.sim}${sameTitle ? ' (title unchanged)' : ''}`)
      if (!DRY) {
        await conn.query(
          `UPDATE share SET title=?, tmdbMeta=? WHERE id=?`,
          [matched.finalTitle, JSON.stringify(matched.meta), row.id]
        )
      }
      adopted++
    } else {
      failed++
      console.log(`[no-match] ${row.id.slice(0, 8)} "${row.title}" basis=${matched?.basis || 'null'}`)
    }
    await new Promise(r => setTimeout(r, 500))
  }
  console.log(`=== done: adopted=${adopted + (DRY ? 0 : adopted)} skipped=${skipped} no-match=${failed} (dry=${DRY}) ===`)
  await conn.end()
}

main().catch(e => { console.error(e); process.exit(1) })
