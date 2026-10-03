/**
 * share 列表查询性能探针（2026-10-04，只读）：
 * 对 dev 库（=生产数据 2 万行）实测管理端/C 端列表各查询形态的耗时与执行计划，
 * 定位「列表接口慢」的真实瓶颈。不做任何写操作。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/share-list-perf/probe.mts
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// 读 .env.development（与 dev 后端同库：生产数据）
const envText = readFileSync(join(process.cwd(), '.env.development'), 'utf8')
const env = Object.fromEntries(
  envText.split('\n').filter(l => l.includes('=') && !l.startsWith('#')).map(l => {
    const i = l.indexOf('=')
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
  })
) as Record<string, string>

const require = createRequire(join(process.cwd(), 'package.json'))
const mysql = require('mysql2/promise') as typeof import('mysql2/promise')

const pool = mysql.createPool({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  user: env.USER_NAME,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME,
  connectionLimit: 2,
  connectTimeout: 15000
})

async function time(label: string, sql: string, times = 2) {
  const runs: number[] = []
  let rows = 0
  for (let i = 0; i < times; i++) {
    const t0 = performance.now()
    const [r] = await pool.query(sql)
    runs.push(Math.round(performance.now() - t0))
    rows = Array.isArray(r) ? r.length : (r as any).affectedRows
  }
  console.log(`${label.padEnd(46)} ${runs.join('/').padEnd(12)}ms ( runs${times} )`)
  return runs[0]
}

async function explain(label: string, sql: string) {
  const [r] = await pool.query('EXPLAIN ' + sql)
  const rows = r as any[]
  const parts = rows.map((p: any) => `${p.table}:${p.type}${p.key ? '/' + p.key : ''} rows=${p.rows}${p.Extra ? ' [' + String(p.Extra).slice(0, 60) + ']' : ''}`)
  console.log(`  EXPLAIN ${label}: ${parts.join(' | ')}`)
}

console.log('==== 表规模 ====')
{
  const [r] = await pool.query(`SELECT table_name, table_rows,
    ROUND(data_length/1024/1024) AS data_mb, ROUND(index_length/1024/1024) AS idx_mb
    FROM information_schema.tables WHERE table_schema = ? AND table_name='share'`, [env.DATABASE_NAME])
  console.log(r)
  const [idx] = await pool.query(`SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) cols
    FROM information_schema.statistics WHERE table_schema=? AND table_name='share'
    GROUP BY index_name`, [env.DATABASE_NAME])
  console.log('索引:', (idx as any[]).map((i: any) => `${i.index_name}(${i.cols})`).join('\n      '))
}

const SRC = `sourceType IN ('crawl','import')`
console.log('\n==== 管理端默认分页（sourceType + createdAt 排序） ====')
await explain('count', `SELECT COUNT(*) FROM share WHERE ${SRC}`)
await time('COUNT(*) 全口径', `SELECT COUNT(*) FROM share WHERE ${SRC}`)
await time('首页 20 行(瘦列)', `SELECT id,title,platform,tmdbMeta,linkStatus FROM share WHERE ${SRC} ORDER BY createdAt DESC, id ASC LIMIT 20`)
await time('尾页 OFFSET 20000', `SELECT id,title FROM share WHERE ${SRC} ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 20000`)

console.log('\n==== 关键词搜索（title LIKE + tmdbMeta.originalTitle LIKE） ====')
const KW_SQL = `SELECT id,title FROM share WHERE ${SRC} AND (title LIKE '%乘风%' OR JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.originalTitle')) LIKE '%乘风%') LIMIT 20`
await explain('keyword', KW_SQL)
await time('keyword 双路 LIKE', KW_SQL)
await time('keyword 仅 title 列', `SELECT id,title FROM share WHERE ${SRC} AND title LIKE '%乘风%' LIMIT 20`)

console.log('\n==== JSON 列筛选（C 端 hasTree / 管理端 codeStatus） ====')
await explain('hasTree', `SELECT id FROM share WHERE ${SRC} AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL LIMIT 20`)
await time('hasTree JSON 判定(C端 publicScope)', `SELECT id FROM share WHERE ${SRC} AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL LIMIT 20`)
await time('COUNT hasTree', `SELECT COUNT(*) FROM share WHERE ${SRC} AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL`)
await time('codeStatus=free 全口径', `SELECT id FROM share WHERE ${SRC} AND (extractCode IS NULL OR extractCode='') AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL LIMIT 20`)

console.log('\n==== JSON 元数据筛选（genre/年份） ====')
await time('year 范围(tmdbMeta JSON)', `SELECT id FROM share WHERE ${SRC} AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.year')) >= '2020' LIMIT 20`)

console.log('\n==== aiReviewStatus / linkStatus 等普通列筛选 ====')
await time('aiReviewStatus=passed', `SELECT id FROM share WHERE ${SRC} AND aiReviewStatus='passed' LIMIT 20`)
await time('linkStatus=1', `SELECT id FROM share WHERE ${SRC} AND linkStatus=1 LIMIT 20`)

await pool.end()
console.log('\n探针结束（只读）')
