/**
 * 5-apply-batch.mjs
 *
 * 读 apply-input-{offset}.json，对 share 表执行 UPDATE：
 *   aiReviewStatus, aiReviewResult, aiReviewedAt
 * 当 aiReviewStatus === 'offline_illegal' 且 setDown=true 时额外 UPDATE share.status=1（下架）。
 *
 * 防覆盖：
 *   WHERE id=? AND aiReviewStatus IS NULL  —— 已审行强制不覆盖
 *
 * 不读 apply-input-{offset}.json 中 dryRun=true 的条目（先 dry-run 看 SQL 再正式跑）。
 *
 * 用法（仓库根）：
 *   cd backend && node ../.temp/ai-manual-review/5-apply-batch.mjs <offset> [--dry-run]
 *   例：
 *     node ../.temp/ai-manual-review/5-apply-batch.mjs 0 --dry-run   # 只打印 SQL，不执行
 *     node ../.temp/ai-manual-review/5-apply-batch.mjs 0             # 实际 UPDATE
 *
 * 输出：apply-result-{offset}.json（每条 affectedRows 与最终 aiReviewStatus）
 *
 * 强烈建议先 --dry-run 看一遍 SQL 再正式跑。
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..', '..')
const BACKEND_PKG = path.join(ROOT, 'backend/package.json')
const ENV_FILE = path.join(ROOT, 'backend/apps/crossPlatformBackend/.env.development')
const require = createRequire(BACKEND_PKG)
const mysql = require('mysql2/promise')

const offset = Number(process.argv[2] ?? 0)
const isDry = process.argv.includes('--dry-run')
if (!Number.isFinite(offset) || offset < 0) {
  console.error('用法: node 5-apply-batch.mjs <offset> [--dry-run]')
  process.exit(2)
}

const inPath = path.join(HERE, `apply-input-${String(offset).padStart(3, '0')}.json`)
const outPath = path.join(HERE, `apply-result-${String(offset).padStart(3, '0')}.json`)
const doc = JSON.parse(readFileSync(inPath, 'utf8'))
const updates = doc.updates ?? []

const envKv = Object.fromEntries(
  readFileSync(ENV_FILE, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const [k, ...rest] = l.split('=')
      return [k.trim(), rest.join('=').trim()]
    }),
)
const cfg = {
  host: envKv.DATABASE_HOST,
  port: Number(envKv.DATABASE_PORT),
  user: envKv.USER_NAME,
  password: envKv.DATABASE_PASSWORD,
  database: envKv.DATABASE_NAME,
  timezone: '+08:00',
  charset: 'utf8mb4',
}

const conn = await mysql.createConnection(cfg)

const results = []
let okCount = 0
let skipCount = 0

for (const u of updates) {
  if (u.dryRun) {
    results.push({ id: u.id, aiReviewStatus: u.aiReviewStatus, setDown: u.setDown, action: 'dry-run-skip' })
    skipCount++
    continue
  }

  const aiReviewResultJson = JSON.stringify(u.aiReviewResult)

  if (isDry) {
    // dry-run：打印 SQL 不执行
    const sqlA = `UPDATE share SET aiReviewStatus=?, aiReviewResult=?, aiReviewedAt=NOW() WHERE id=? AND aiReviewStatus IS NULL`
    const sqlB = `UPDATE share SET status=1 WHERE id=? AND aiReviewStatus=?`
    console.log(`[dry-run] ${u.id} → status=${u.aiReviewStatus}${u.setDown ? ' + status=1' : ''}`)
    console.log(`  sqlA: ${sqlA}`)
    console.log(`  paramsA: [${u.aiReviewStatus}, ${aiReviewResultJson.slice(0, 80)}..., ${u.id}]`)
    if (u.setDown) {
      console.log(`  sqlB: ${sqlB}`)
      console.log(`  paramsB: [${u.id}, ${u.aiReviewStatus}]`)
    }
    results.push({ id: u.id, aiReviewStatus: u.aiReviewStatus, setDown: u.setDown, action: 'dry-run-printed' })
    skipCount++
    continue
  }

  try {
    const [r1] = await conn.query(
      `UPDATE share SET aiReviewStatus=?, aiReviewResult=?, aiReviewedAt=NOW() WHERE id=? AND aiReviewStatus IS NULL`,
      [u.aiReviewStatus, aiReviewResultJson, u.id],
    )
    const affected1 = r1.affectedRows
    let affected2 = 0
    if (u.setDown) {
      const [r2] = await conn.query(
        `UPDATE share SET status=1 WHERE id=? AND aiReviewStatus=?`,
        [u.id, u.aiReviewStatus],
      )
      affected2 = r2.affectedRows
    }
    results.push({ id: u.id, aiReviewStatus: u.aiReviewStatus, setDown: u.setDown, affected1, affected2 })
    okCount += affected1
  } catch (e) {
    results.push({ id: u.id, aiReviewStatus: u.aiReviewStatus, setDown: u.setDown, error: String(e?.message || e) })
  }
}

writeFileSync(outPath, JSON.stringify({ ts: new Date().toISOString(), mode: isDry ? 'dry-run' : 'execute', count: updates.length, okCount, skipCount, results }, null, 2), 'utf8')

let summary = `==> ${isDry ? 'DRY-RUN' : 'EXEC'} offset=${offset}: 处理 ${updates.length} 条, 实际写入 ${okCount} 条, 跳过 ${skipCount} 条\n`
summary += `==> 输出: ${outPath}\n`
const byStatus = {}
for (const r of results) {
  if (r.error) continue
  const k = r.aiReviewStatus + (r.setDown ? '(apply=status=1)' : '')
  byStatus[k] = (byStatus[k] ?? 0) + (r.affected1 ?? 0)
}
for (const [k, v] of Object.entries(byStatus)) summary += `  - ${k}: ${v}\n`
const errs = results.filter((r) => r.error)
if (errs.length) {
  summary += `  - 错误: ${errs.length} 条\n`
  for (const e of errs) summary += `    ${e.id}: ${e.error}\n`
}
console.log(summary)

await conn.end()