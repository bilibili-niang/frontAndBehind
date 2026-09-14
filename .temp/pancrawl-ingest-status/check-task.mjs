/**
 * 探针:查远程库 pan_crawl_task 最近任务行,判断服务器 ingest-tmdb-movies.mts 脚本是否还活着。
 * 用法:cd backend/apps/crossPlatformBackend && node ../../../.temp/pancrawl-ingest-status/check-task.mjs
 */
import { createRequire } from 'node:module'
const require = createRequire(new URL('file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json'))
require('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const { Sequelize, QueryTypes } = require('sequelize')
const seq = new Sequelize(process.env.DATABASE_NAME, process.env.DATABASE_USER || 'root', process.env.DATABASE_PASSWORD, {
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  dialect: 'mysql',
  logging: false,
  dialectOptions: { connectTimeout: 10000 }
})

await seq.authenticate()
console.log('DB 连接成功:', `${process.env.DATABASE_HOST}:${process.env.DATABASE_PORT}/${process.env.DATABASE_NAME}`)

// 最近 15 条爬取任务行(含 ingest 脚本建的手动任务)
const rows = await seq.query(
  `SELECT id, mode, status, remark, totalKeywords, processedKeywords, importedCount, duplicateCount, failCount,
          createdAt, updatedAt, finishedAt
     FROM pan_crawl_task ORDER BY createdAt DESC LIMIT 15`,
  { type: QueryTypes.SELECT }
)
console.log('\n== pan_crawl_task 最近 15 条 ==')
for (const r of rows) {
  console.log(
    `[${r.createdAt}] id=${r.id} mode=${r.mode} status=${r.status} 进度=${r.processedKeywords ?? '?'}/${r.totalKeywords ?? '?'} 导入=${r.importedCount} 重复=${r.duplicateCount} 失败=${r.failCount} updatedAt=${r.updatedAt} remark=${r.remark || ''}`
  )
}

// 脚本痕迹:tmdb_ingest_* 的关键词来源
const kw = await seq.query(
  `SELECT id, keyword, source, taskId, searchCount, importCount, lastUsedAt FROM pan_crawl_keyword
     WHERE source LIKE 'tmdb_ingest%' ORDER BY lastUsedAt DESC LIMIT 5`,
  { type: QueryTypes.SELECT }
).catch(() => null)
if (kw) {
  console.log('\n== tmdb_ingest 关键词最近 5 条 ==')
  for (const r of kw) console.log(`lastUsed=${r.lastUsedAt} id=${r.id} ${r.keyword} taskId=${r.taskId} search=${r.searchCount} import=${r.importCount}`)
} else {
  console.log('\n(pan_crawl_keyword 无 tmdb_ingest 记录或表名不同)')
}

await seq.close()
