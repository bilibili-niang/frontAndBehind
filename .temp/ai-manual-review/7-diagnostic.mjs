/**
 * 7-diagnostic.mjs
 *
 * 直接看 share 表当前状态：按 createdAt DESC 列前 70 个 id，
 * 标注每个 id 的 aiReviewStatus / aiReviewedAt / engine 字段。
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..', '..')
const BACKEND_PKG = path.join(ROOT, 'backend/package.json')
const ENV_FILE = path.join(ROOT, 'backend/apps/crossPlatformBackend/.env.development')
const require = createRequire(BACKEND_PKG)
const mysql = require('mysql2/promise')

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

// 按 createdAt DESC 看前 80 行的 id + aiReviewStatus + aiReviewedAt + status + metaMatchStatus
const [rows] = await conn.query(
  `SELECT
     id,
     LEFT(title, 24) AS title_short,
     status,
     aiReviewStatus,
     aiReviewedAt,
     metaMatchStatus,
     JSON_UNQUOTE(JSON_EXTRACT(aiReviewResult, '$.engine')) AS engine,
     createdAt
   FROM share
   ORDER BY createdAt DESC, id ASC
   LIMIT 80`,
)
console.log(`==> share 表按 createdAt DESC 前 80 行：`)
console.log(`${'行号'.padEnd(4)} ${'id'.padEnd(34)} ${'title'.padEnd(26)} ${'status'.padEnd(6)} ${'aiRStatus'.padEnd(14)} ${'engine'.padEnd(12)} ${'metaMatch'.padEnd(12)} createdAt`)
for (let i = 0; i < rows.length; i++) {
  const r = rows[i]
  const reviewedAt = r.aiReviewedAt ? new Date(r.aiReviewedAt).toISOString().slice(11, 19) : '(未审)'
  console.log(
    `${(i + 1).toString().padEnd(4)} ${(r.id ?? '').padEnd(34)} ${(r.title_short ?? '').padEnd(26)} ${String(r.status).padEnd(6)} ${(r.aiReviewStatus ?? '(NULL)').padEnd(14)} ${(r.engine ?? '').padEnd(12)} ${(r.metaMatchStatus ?? '').padEnd(12)} ${String(r.createdAt).slice(0, 23)} (ai reviewed=${reviewedAt})`,
  )
}

// 统计：当前还剩多少候选
const [[c]] = await conn.query(
  `SELECT COUNT(*) AS total FROM share WHERE status = 0 AND aiReviewStatus IS NULL AND deletedAt IS NULL`,
)
console.log(`\n==> 候选剩余: ${c.total}`)

await conn.end()