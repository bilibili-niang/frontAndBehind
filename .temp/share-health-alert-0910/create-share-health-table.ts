/**
 * 建表：share_health_snapshot（R11 资源健康度日报快照）
 *
 * 只 CREATE TABLE IF NOT EXISTS 本表，不动任何既有表（init-db 的 sync alter 风险见
 * .docs/09-10/攒点工具需求开发文档.md §7）。dev 与生产同库（admin_project@122.51.117.18）。
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/create-share-health-table.ts
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  console.log(`已连库 ${process.env.DATABASE_NAME}@${process.env.DATABASE_HOST}`)

  await conn.query(`
    CREATE TABLE IF NOT EXISTS \`share_health_snapshot\` (
      \`id\` CHAR(32) NOT NULL,
      \`statDate\` DATE NOT NULL,
      \`metrics\` JSON NOT NULL,
      \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uk_share_health_statDate\` (\`statDate\`),
      KEY \`idx_share_health_createdAt\` (\`createdAt\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `)
  console.log('CREATE TABLE IF NOT EXISTS 执行完成')

  const [tables]: any = await conn.query(`SHOW TABLES LIKE 'share_health_snapshot'`)
  const [cols]: any = await conn.query(`SHOW COLUMNS FROM share_health_snapshot`)
  const [idx]: any = await conn.query(`SHOW INDEX FROM share_health_snapshot`)
  console.log('表存在:', tables.length === 1)
  console.log('列:', cols.map((c: any) => `${c.Field}(${c.Type})`).join(', '))
  console.log('索引:', [...new Set(idx.map((i: any) => i.Key_name))].join(', '))

  await conn.end()
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
