/**
 * 抽样查看 share 表 AI 审查结果结构与分布，校准代码审查器设计。
 * 用法：node .temp/code-review-dev/sample-ai-results.mjs
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const require = createRequire(resolve(process.cwd(), 'backend/apps/crossPlatformBackend/package.json'))
const mysql = require('mysql2/promise')

const env = Object.fromEntries(
  readFileSync(resolve(process.cwd(), 'backend/apps/crossPlatformBackend/.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  user: env.USER_NAME,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME
})

// mysql2 对 JSON 列已自动 parse，无需 JSON.parse
const parseMaybe = (v) => (typeof v === 'string' ? JSON.parse(v) : v)

const [dist] = await conn.query("SELECT aiReviewStatus, COUNT(*) n FROM share WHERE deletedAt IS NULL GROUP BY aiReviewStatus ORDER BY n DESC")
console.log('== 状态分布 ==')
console.table(dist)

const [worksDist] = await conn.query(
  "SELECT JSON_LENGTH(aiReviewResult->'$.works') wn, COUNT(*) n FROM share WHERE deletedAt IS NULL AND aiReviewResult IS NOT NULL GROUP BY wn ORDER BY wn"
)
console.log('== works 数分布 ==')
console.table(worksDist)

// 一条 works>1 样例（合集）与一条 works=1 样例
const [multi] = await conn.query(
  "SELECT id,title,aiReviewStatus,aiReviewResult FROM share WHERE deletedAt IS NULL AND JSON_LENGTH(aiReviewResult->'$.works') >= 3 LIMIT 1"
)
if (multi[0]) {
  console.log('== works>=3 样例 ==')
  console.log('title:', multi[0].title, '| status:', multi[0].aiReviewStatus)
  const r = parseMaybe(multi[0].aiReviewResult)
  console.log(JSON.stringify({ ...r, works: r.works.slice(0, 3) }, null, 2).slice(0, 2500))
}

const [one] = await conn.query(
  "SELECT id,title,aiReviewStatus,aiReviewResult FROM share WHERE deletedAt IS NULL AND JSON_LENGTH(aiReviewResult->'$.works') = 1 LIMIT 1"
)
if (one[0]) {
  console.log('== works=1 样例 ==')
  console.log('title:', one[0].title, '| status:', one[0].aiReviewStatus)
  const r = parseMaybe(one[0].aiReviewResult)
  console.log(JSON.stringify(r, null, 2).slice(0, 1500))
}

// works 的 tmdbId 命中率（富化质量）
const [rows] = await conn.query(
  "SELECT aiReviewResult->'$.works' w FROM share WHERE deletedAt IS NULL AND aiReviewResult IS NOT NULL AND JSON_LENGTH(aiReviewResult->'$.works') > 0 LIMIT 3000"
)
let total = 0, enriched = 0, withSeason = 0
for (const row of rows) {
  for (const w of parseMaybe(row.w)) {
    total++
    if (w.tmdbId > 0) enriched++
    if (w.seasonNumber) withSeason++
  }
}
console.log(`== works 富化质量（前3000行）== works总数=${total} tmdbId>0=${enriched}(${((enriched / total) * 100).toFixed(1)}%) 带季=${withSeason}`)

await conn.end()
