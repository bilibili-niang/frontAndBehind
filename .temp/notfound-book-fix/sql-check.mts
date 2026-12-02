/**
 * 脚本 SQL 全量验证（本地库 EXPLAIN + 只读 SELECT 实跑，零写入）
 *
 * 覆盖 core.mts 的捞数/计数/写回 SQL 与入口脚本的只读 SELECT，
 * 用 mysql2.format 展开占位符，避免「占位符个数与参数不匹配」漏检。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/sql-check.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { existsSync, readFileSync } from 'node:fs'

import {
  buildTargetSql, COUNT_POOL_SQL, COUNT_TARGET_SQL, buildShareUpdateSql,
  buildRetrievedAtUpdateSql, buildItemBase, itemUpsertSql, buildEdgeUpsertSql, buildRebindSql
} from './core.mts'

const appDir = process.cwd()
const req = createRequire(path.join(appDir, 'package.json'))
const mysqlPromise = req('mysql2/promise')
const mysqlCore = req('mysql2')

function envVal(file: string, key: string): string {
  if (!existsSync(file)) return ''
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.startsWith(key + '=')) return line.slice(key.length + 1).trim()
  }
  return ''
}

const envFile = path.join(appDir, '.env')
const rawHost = envVal(envFile, 'DATABASE_HOST') || '127.0.0.1'
const hostPort = rawHost.match(/^([^:]+):(\d+)$/)
const cfg = {
  host: hostPort ? hostPort[1] : rawHost,
  port: Number(hostPort ? hostPort[2] : envVal(envFile, 'DATABASE_PORT') || 3306),
  user: envVal(envFile, 'USER_NAME') || 'root',
  password: envVal(envFile, 'DATABASE_PASSWORD'),
  database: envVal(envFile, 'DATABASE_NAME') || 'admin_project_test',
  charset: 'utf8mb4'
}
if (!/^(127\.0\.0\.1|localhost|::1)$/i.test(cfg.host)) {
  throw new Error(`SQL 验证只允许本地库，实际 host=${cfg.host}`)
}

const meta = {
  tmdbId: 123456, source: 'googlebooks', mediaType: 'book', title: '无情月球',
  originalTitle: '无情月球', releaseDate: null, year: null, posterPath: null,
  backdropPath: null, overview: '', voteAverage: null, genres: ['历史'], retrievedAt: new Date().toISOString()
}
const now = '2026-12-02 00:00:00'
const share = { id: 'share-check', title: '《无情月球》（azw3+epub+mobi+pdf)' }
const item = buildItemBase(meta, now)

interface Check { name: string; sql: string; params: any[]; run?: boolean }
const checks: Check[] = [
  { name: 'COUNT_POOL_SQL', sql: COUNT_POOL_SQL, params: [], run: true },
  { name: 'COUNT_TARGET_SQL', sql: COUNT_TARGET_SQL, params: [], run: true },
  { name: 'buildTargetSql', sql: buildTargetSql([]).sql, params: buildTargetSql([]).params, run: true },
  { name: 'buildTargetSql(--only)', sql: buildTargetSql(['a', 'b']).sql, params: buildTargetSql(['a', 'b']).params, run: true },
  { name: 'buildShareUpdateSql(matched)', ...buildShareUpdateSql(share, meta, 'matched', now) },
  { name: 'buildShareUpdateSql(not_found)', ...buildShareUpdateSql(share, meta, 'not_found', now) },
  { name: 'buildRetrievedAtUpdateSql', ...buildRetrievedAtUpdateSql(share, meta, now) },
  { name: 'itemUpsertSql', ...itemUpsertSql(item) },
  { name: 'buildEdgeUpsertSql', ...buildEdgeUpsertSql('item-check', 'share-check', now) },
  ...buildRebindSql(['old-item'], 'item-check', 'share-check').map((s, i) => ({ name: `buildRebindSql[${i}]`, ...s })),
  { name: '入口: share_item by groupKey', sql: 'SELECT id FROM share_item WHERE groupKey=?', params: [item.groupKey], run: true },
  {
    name: '入口: old mirror edges',
    sql: 'SELECT DISTINCT itemId FROM share_item_map WHERE shareId=? AND evidence IS NULL AND itemId<>?',
    params: ['share-check', 'item-check'], run: true
  }
]

const conn = await mysqlPromise.createConnection(cfg)
try {
  console.log(`本地 MySQL 验证：${cfg.host}:${cfg.port}/${cfg.database}`)
  let failed = 0
  for (const c of checks) {
    const sql = mysqlCore.format(c.sql, c.params)
    const placeholders = (c.sql.match(/\?/g) ?? []).length
    if (placeholders !== c.params.length) {
      console.log(`❌ ${c.name}: 占位符 ${placeholders} ≠ 参数 ${c.params.length}`)
      failed++
      continue
    }
    try {
      await conn.query('EXPLAIN ' + sql)
      if (c.run && /^SELECT/i.test(c.sql)) {
        const runSql = /\bLIMIT\b/i.test(c.sql) ? sql : `${sql} LIMIT 1`
        await conn.query(runSql)
      }
      console.log(`✅ ${c.name}`)
    } catch (e: any) {
      console.log(`❌ ${c.name}: ${String(e?.message ?? e).slice(0, 220)}`)
      failed++
    }
  }
  if (failed > 0) throw new Error(`${failed} 条 SQL 验证失败`)
  console.log(`全部 ${checks.length} 条 SQL 通过本地 MySQL 验证`)
} finally {
  await conn.end()
}
