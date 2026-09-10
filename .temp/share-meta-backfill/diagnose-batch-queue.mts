/**
 * A0 卡点定位：batchEnrich 早停 vs enrichByTitle 直调成功 的差异验证
 *
 * 假设：findNeedEnrichMeta(where tmdbMeta IS NULL, createdAt DESC) 不过滤 manualMatch，
 * 队头若堆着 manualMatch=true 的行（手动匹配功能标记但未完成匹配），
 * enrichShareLazy 第一行 `if (share.manualMatch) return false` 直接拒绝 → 连续 3 条 → 早停。
 *
 * 本脚本只读：打印队头 20 条的 id/title/manualMatch/sourceType/createdAt 分布。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-meta-backfill/diagnose-batch-queue.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })

  // 与 findNeedEnrichMeta 同口径（paranoid 自动带 deletedAt IS NULL）
  const [rows]: any = await conn.query(`
    SELECT id, title, manualMatch, sourceType, status, createdAt
      FROM share WHERE deletedAt IS NULL AND tmdbMeta IS NULL
     ORDER BY createdAt DESC LIMIT 20`)

  console.log(`队头 ${rows.length} 条（findNeedEnrichMeta 视角，createdAt DESC）：`)
  for (const r of rows) {
    console.log(`  manualMatch=${r.manualMatch} ${r.sourceType}/${r.status} ${String(r.createdAt).slice(0, 16)} "${String(r.title).slice(0, 30)}" [${r.id.slice(0, 8)}]`)
  }

  const [stat]: any = await conn.query(`
    SELECT manualMatch, COUNT(*) c FROM share
     WHERE deletedAt IS NULL AND tmdbMeta IS NULL GROUP BY manualMatch`)
  console.log('\ntmdbMeta IS NULL 总体分布：', JSON.stringify(stat))
  await conn.end()
}
main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
