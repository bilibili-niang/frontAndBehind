/**
 * code 引擎端到端探针：定向重审 N 条（先备份 aiReview* 三列 + status/categoryId，跑完恢复）
 *
 * 用法：cd backend/apps/crossPlatformBackend
 *       pnpm exec cross-env NODE_ENV=local dotenv -e .env -- tsx ../../../.temp/code-review-dev/e2e-code-engine.mts [条数=5]
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { aiReviewService } from '@/service/Share/AiReviewService'
import db from '@/config/db'

const HERE = resolve(new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const APP_DIR = resolve(HERE, '../../backend/apps/crossPlatformBackend')
const require = createRequire(resolve(APP_DIR, 'package.json'))
const mysql = require('mysql2/promise')

const env = Object.fromEntries(
  readFileSync(resolve(APP_DIR, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)

const N = Number(process.argv[2] || 5)
// 备份/恢复走独立 mysql2 连接（不经过 sequelize，保证恢复原值）
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
const parseMaybe = (v: unknown) => (typeof v === 'string' ? JSON.parse(v as string) : v)

const [rows]: any[] = await conn.query(
  `SELECT id, title, aiReviewStatus, aiReviewResult, aiReviewedAt, status, categoryId
     FROM share WHERE deletedAt IS NULL AND aiReviewStatus IS NOT NULL AND fileTree IS NOT NULL
     ORDER BY RAND() LIMIT ${N}`
)
const ids = rows.map((r: any) => r.id)
console.log('定向重审：', rows.map((r: any) => `${String(r.title).slice(0, 20)}(${r.aiReviewStatus})`).join(' | '))

const backup = rows.map((r: any) => ({
  id: r.id,
  aiReviewStatus: r.aiReviewStatus,
  aiReviewResult: r.aiReviewResult ? JSON.stringify(r.aiReviewResult) : null,
  aiReviewedAt: r.aiReviewedAt,
  status: r.status,
  categoryId: r.categoryId
}))

try {
  const summary = await aiReviewService.runBatch({ engine: 'code', ids, apply: true, concurrency: 3 })
  console.log('runBatch 汇总：', JSON.stringify(summary))

  const [after]: any[] = await conn.query(`SELECT id, title, aiReviewStatus, aiReviewResult FROM share WHERE id IN (?)`, [ids])
  for (const r of after) {
    const result = parseMaybe(r.aiReviewResult) || {}
    const works = (result.works || []).slice(0, 3).map((w: any) => `${w.aiTitle || w.title}(tmdb=${w.tmdbId})`)
    console.log(`- ${String(r.title).slice(0, 24)} → ${r.aiReviewStatus} | engine=${result.engine} works=${result.worksCount} [${works.join(' ∥ ')}]`)
  }
} finally {
  console.log('恢复原值…')
  for (const b of backup) {
    await conn.query(`UPDATE share SET aiReviewStatus=?, aiReviewResult=?, aiReviewedAt=?, status=?, categoryId=? WHERE id=?`, [
      b.aiReviewStatus,
      b.aiReviewResult,
      b.aiReviewedAt,
      b.status,
      b.categoryId,
      b.id
    ])
  }
  const [sample]: any[] = await conn.query(`SELECT id, aiReviewStatus FROM share WHERE id IN (?)`, [ids])
  console.log('恢复后状态：', sample.map((r: any) => r.aiReviewStatus).join(','))
}
await db.sequelize?.close?.().catch?.(() => {})
await conn.end()
process.exit(0)
