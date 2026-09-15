/**
 * 存量 status=2（已删除）数据迁移为 paranoid 软删
 *
 * 背景（2026-09-15）：管理端删除语义切换——adminRemove 从「status 置 2 状态位删除」
 * 改为「paranoid 软删写 deletedAt」。存量 status=2 的行需一次性迁移：
 *   - 写 deletedAt = NOW()（进入软删态，C 端 paranoid 自动滤掉）
 *   - status 复位为 0（上架）——删除语义此后完全由 deletedAt 承载，status 不再存"已删除"
 *
 * 依赖解析：脚本在 app 目录外，用 createRequire 从 app 路径解析 pnpm 依赖（AGENTS.md §17.14）
 *
 * 用法：
 *  ① cd backend/apps/crossPlatformBackend
 *  ② npx dotenv -e .env -- npx tsx R:/frontAndBehind/.temp/db-fix-migrate/migrate-status2-to-paranoid.ts           # dry-run
 *  ③ npx dotenv -e .env -- npx tsx R:/frontAndBehind/.temp/db-fix-migrate/migrate-status2-to-paranoid.ts --execute # 真实写库
 */

import { createRequire } from 'node:module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')

const EXECUTE = process.argv.includes('--execute')

// 直连裸 SQL（不引模型：模型走 tsconfig paths，脚本外跑解析不到 @/）
async function main() {
  const dbHost = process.env.DATABASE_HOST || '127.0.0.1'
  const dbPort = Number(process.env.DATABASE_PORT) || 3306
  const dbUser = process.env.USER_NAME
  const dbPass = process.env.DATABASE_PASSWORD
  const dbName = process.env.DATABASE_NAME || 'admin_project'

  const seq = new Sequelize(dbName, dbUser, dbPass, {
    dialect: 'mysql',
    host: dbHost,
    port: dbPort,
    logging: false
  })

  console.log('========================================')
  console.log('share 存量 status=2 迁移为 paranoid 软删')
  console.log(`模式: ${EXECUTE ? '真实写库（--execute）' : 'dry-run（只读，仅报告）'}`)
  console.log(`目标库: ${dbName}@${dbHost}:${dbPort}`)
  console.log('========================================\n')

  const [targets] = await seq.query(
    "SELECT id, title, platform, createdAt FROM `share` WHERE status = 2 AND deletedAt IS NULL",
    { raw: true }
  )
  console.log(`待迁移行数（status=2 且 deletedAt 为空）: ${targets.length}`)
  for (const t of targets.slice(0, 10)) {
    console.log(`  - ${t.id} [${t.platform}] ${String(t.title).slice(0, 30)} createdAt=${t.createdAt}`)
  }
  if (targets.length > 10) console.log(`  ... 共 ${targets.length} 条`)

  if (!EXECUTE) {
    console.log('\ndry-run 结束，未写库。加 --execute 真实迁移。')
    await seq.close()
    return
  }

  const [, meta] = await seq.query(
    "UPDATE `share` SET status = 0, deletedAt = NOW(), updatedAt = NOW() WHERE status = 2 AND deletedAt IS NULL",
    { raw: true }
  )
  console.log(`\n已迁移 ${meta.affectedRows} 行（status 复位上架，deletedAt 写入当前时间）`)

  const [[{ remain }]] = await seq.query(
    "SELECT COUNT(*) AS remain FROM `share` WHERE status = 2", { raw: true }
  )
  console.log(`校验：剩余 status=2 行数: ${remain}`)
  const [[{ softDeleted }]] = await seq.query(
    "SELECT COUNT(*) AS softDeleted FROM `share` WHERE deletedAt IS NOT NULL", { raw: true }
  )
  console.log(`校验：软删行总数: ${softDeleted}`)

  await seq.close()
}

main().catch(err => {
  console.error('迁移失败:', err)
  process.exit(1)
})
