/** listWorks 瘦身查询分段计时：定位 6s 瓶颈在 SQL 还是 ORM 装配 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
const require = createRequire(resolve(process.cwd(), 'backend/apps/crossPlatformBackend/package.json'))
const mysql = require('mysql2/promise')
const env = Object.fromEntries(readFileSync(resolve(process.cwd(), 'backend/apps/crossPlatformBackend/.env'), 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
const time = async (label, sql) => {
  const t0 = Date.now()
  const [rows] = await conn.query(sql)
  const bytes = JSON.stringify(rows).length
  console.log(`${label}: ${Date.now() - t0}ms rows=${rows.length} bytes=${(bytes / 1024 / 1024).toFixed(2)}MB`)
  return rows
}
const BASE = `FROM share WHERE deletedAt IS NULL AND sourceType='crawl' AND status=0 AND JSON_TYPE(JSON_EXTRACT(fileTree,'$.tree')) IS NOT NULL AND JSON_TYPE(JSON_EXTRACT(fileTree,'$.tree')) <> 'NULL'`
await time('A 全行(tmdbMeta整列)', `SELECT id,title,platform,extractCode,linkStatus,linkCheckedAt,viewCount,createdAt, tmdbMeta, JSON_EXTRACT(aiReviewResult,'$.works[*].tmdbId') wIds, JSON_EXTRACT(aiReviewResult,'$.works[*].seasonNumber') wSeasons, JSON_EXTRACT(fileTree,'$.fileCount') fCount ${BASE} ORDER BY viewCount DESC`)
await time('B JSON_OBJECT投影', `SELECT id,title,platform,extractCode,linkStatus,linkCheckedAt,viewCount,createdAt, JSON_OBJECT('tmdbId', CAST(tmdbMeta->>'$.tmdbId' AS SIGNED),'title',tmdbMeta->>'$.title','year',CAST(tmdbMeta->>'$.year' AS SIGNED),'posterPath',tmdbMeta->>'$.posterPath','voteAverage',tmdbMeta->>'$.voteAverage') meta, JSON_EXTRACT(aiReviewResult,'$.works[*].tmdbId') wIds, JSON_EXTRACT(aiReviewResult,'$.works[*].seasonNumber') wSeasons, JSON_EXTRACT(fileTree,'$.fileCount') fCount ${BASE} ORDER BY viewCount DESC`)
await time('C 纯标量列(无JSON)', `SELECT id,title,platform,extractCode,linkStatus,linkCheckedAt,viewCount,createdAt ${BASE} ORDER BY viewCount DESC`)
await conn.end()
