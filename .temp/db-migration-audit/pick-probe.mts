/**
 * 只读：为 P3 端到端验证挑选一条本地库探针 share。
 * 优先：有 tmdbMeta + 有主绑定边 + manualMatch=true（能验证 force 解锁）。
 * 运行：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=local dotenv -e .env -- tsx ../../../.temp/db-migration-audit/pick-probe.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const appDir = process.cwd()
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { addAliases } = appRequire('module-alias')
addAliases({ '@': path.join(appDir, 'src') })
const seq = (await import(pathToFileURL(path.join(appDir, 'src/config/db.ts')).href)).default as any

const q = async (sql: string, repl?: any[]) => (await seq.query(sql, { replacements: repl }))[0] as any[]

// 分两步查：本地库 share.id 与 share_item_map.shareId 排序规则不同，JOIN 会报 collation 冲突
const pick = async (extraWhere: string) => {
  const rows = await q(
    `SELECT id, title, platform, manualMatch, metaMatchStatus,
            LEFT(tmdbMeta, 200) AS metaHead
     FROM share
     WHERE deletedAt IS NULL AND tmdbMeta IS NOT NULL ${extraWhere}
     ORDER BY updatedAt DESC LIMIT 20`
  )
  const out: any[] = []
  for (const r of rows) {
    const edges = await q(`SELECT COUNT(*) AS c FROM share_item_map WHERE shareId = BINARY ?`, [r.id])
    if (Number(edges[0]?.c) >= 1) out.push({ ...r, edges: Number(edges[0].c) })
    if (out.length >= 5) break
  }
  return out
}
const locked = await pick('AND manualMatch = 1')
const fallback = await pick('')
const counts = await q(
  `SELECT
     (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL) AS shareTotal,
     (SELECT COUNT(*) FROM share WHERE manualMatch=1 AND deletedAt IS NULL) AS locked,
     (SELECT COUNT(*) FROM app_log) AS logs,
     (SELECT COUNT(*) FROM userMessage) AS msgs`
)
process.stdout.write(JSON.stringify({ counts: counts[0], locked, fallback }, null, 2) + '\n')
process.exit(0)
