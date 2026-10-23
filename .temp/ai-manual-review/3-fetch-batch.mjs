/**
 * 3-fetch-batch.mjs
 *
 * 按轮次分页拉「上架中 + 未审查 + 未软删」候选（与 aiReviewService.runBatch 标准口径一致），
 * 写入 .temp/ai-manual-review/pending-batch-{offset}.json。
 *
 * 用法（仓库根）：
 *   cd backend && node ../.temp/ai-manual-review/3-fetch-batch.mjs <offset> <size>
 *   例：node ../.temp/ai-manual-review/3-fetch-batch.mjs 0 12
 *
 * 输出：
 *   pending-batch-{offset}.json — 本批次的「审查输入」完整快照（id + title + fileTree + tmdbMeta 等）
 *   pending-batch-{offset}.summary.txt — 本批次的简表（id / title / platform / hasTree）
 *
 * 不修改任何数据；只读。
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..', '..')
const BACKEND_PKG = path.join(ROOT, 'backend/package.json')
const ENV_FILE = path.join(ROOT, 'backend/apps/crossPlatformBackend/.env.development')
const require = createRequire(BACKEND_PKG)
const mysql = require('mysql2/promise')

const offset = Number(process.argv[2] ?? 0)
const size = Number(process.argv[3] ?? 12)
if (!Number.isFinite(offset) || !Number.isFinite(size) || offset < 0 || size <= 0) {
  console.error('用法: node 3-fetch-batch.mjs <offset> <size>')
  process.exit(2)
}

// 读 .env.development 拿凭据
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

// 全局剩余量（用于 offset 越界告警）
const [[totalRow]] = await conn.query(
  `SELECT COUNT(*) AS total FROM share WHERE status = 0 AND aiReviewStatus IS NULL AND deletedAt IS NULL`,
)
const totalPending = Number(totalRow.total)

// mysql2 不支持 LIMIT/OFFSET 参数化（? 占位符只支持数据值）。改为字符串拼接 + 类型守卫
const offsetInt = Math.max(0, Math.floor(offset))
const sizeInt = Math.max(1, Math.floor(size))
const sql = `SELECT
     id,
     userId,
     title,
     platform,
     sourceType,
     url,
     extractCode,
     fileTree,
     tmdbMeta,
     metaMatchStatus,
     manualMatch,
     hasTree,
     treeFileCount,
     treeTotalSize,
     linkStatus,
     linkCheckedAt,
     createdAt,
     updatedAt
   FROM share
   WHERE status = 0 AND aiReviewStatus IS NULL AND deletedAt IS NULL
   ORDER BY createdAt DESC, id ASC
   LIMIT ${sizeInt} OFFSET ${offsetInt}`
const [rows] = await conn.query(sql)

const ts = new Date().toISOString().replace(/[:.]/g, '-')
const outJson = path.join(HERE, `pending-batch-${String(offset).padStart(3, '0')}.json`)
const outSummary = path.join(HERE, `pending-batch-${String(offset).padStart(3, '0')}.summary.txt`)

const enriched = rows.map((r) => ({
  ...r,
  fileTreeParsed: r.fileTree ? (typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree) : null,
  tmdbMetaParsed: r.tmdbMeta ? (typeof r.tmdbMeta === 'string' ? JSON.parse(r.tmdbMeta) : r.tmdbMeta) : null,
  fileTreeText: null, // 我审查时按需生成；这里保留 JSON 原始结构
}))

writeFileSync(outJson, JSON.stringify({ ts, offset, size, totalPending, rows: enriched }, null, 2), 'utf8')

let summary = `批次 offset=${offset}, size=${size}, 实际拉取 ${rows.length} 条, 总剩余 ${totalPending} 条\n生成时间: ${ts}\n\n`
summary += '─'.repeat(110) + '\n'
summary += `${'id'.padEnd(34)} ${'title'.slice(0, 38).padEnd(40)} ${'plat'.padEnd(8)} ${'hasTree'.padEnd(7)} ${'mm'.padEnd(11)} created\n`
summary += '─'.repeat(110) + '\n'
for (const r of rows) {
  summary +=
    `${(r.id ?? '').padEnd(34)} ${(r.title ?? '').slice(0, 38).padEnd(40)} ${(r.platform ?? '').padEnd(8)} ${String(r.hasTree).padEnd(7)} ${(r.metaMatchStatus ?? '').padEnd(11)} ${String(r.createdAt)}\n`
}
summary += '─'.repeat(110) + '\n'
writeFileSync(outSummary, summary, 'utf8')

console.log(`==> 批次 offset=${offset}, size=${size} 拉取完成`)
console.log(`  本批实际行数: ${rows.length}`)
console.log(`  全库剩余候选: ${totalPending}`)
console.log(`  输出: ${outJson}`)
console.log(`  摘要: ${outSummary}`)

await conn.end()