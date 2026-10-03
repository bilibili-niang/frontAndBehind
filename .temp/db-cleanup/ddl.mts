/**
 * db-cleanup DDL（2026-10-04，依据 .temp/db-audit/readme.md 审计结论执行）
 *
 * 前置：backup/share-*.sql.gz（mysqldump 全量备份，先备份后执行）
 * 变更（单条 ALTER 一次重建）：
 *   1. DROP COLUMN recoveryPages —— 提码找回功能下线死列（模型已删，仅 migration 文件引用）
 *   2. MODIFY url VARCHAR(2000) —— 水位 991/1000 告急扩列
 *   3. DROP INDEX idx_share_status_viewCount —— DB 悬空索引（模型无此定义，status 单列统计走 idx_share_status_createdAt）
 *   4. DROP INDEX idx_share_title —— title 仅双侧 %LIKE% 与 LOWER(REPLACE()) IN 查询，索引无消费
 * 回滚：zcat backup/share-*.sql.gz | mysql 恢复表结构与数据
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/db-cleanup/ddl.mts
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    multipleStatements: false
  })
  console.log('执行 DDL（15k 行表重建，预计数秒）...')
  const t0 = Date.now()
  await conn.query(`ALTER TABLE share
    DROP COLUMN recoveryPages,
    MODIFY url VARCHAR(2000) NOT NULL,
    DROP INDEX idx_share_status_viewCount,
    DROP INDEX idx_share_title`)
  console.log(`DDL 完成，耗时 ${Date.now() - t0}ms`)

  const [cols] = await conn.query(`SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='share' AND COLUMN_NAME IN ('url','recoveryPages')`)
  console.log('列核验:', JSON.stringify(cols))
  const [idx] = await conn.query(`SELECT DISTINCT INDEX_NAME FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='share'`)
  console.log('剩余索引:', idx.map((r: any) => Object.values(r)[0]).join(', '))
  const [row] = await conn.query(`SELECT COUNT(*) n, MAX(CHAR_LENGTH(url)) maxUrl FROM share`)
  console.log('数据核验:', JSON.stringify(row))
  await conn.end()
}

void main()
