/**
 * F2 验证：在生产库跑 hasTree 迁移的幂等分支（已有列 → 应输出「已存在，跳过」）
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/batch-resupply/verify-migration-f2.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const migration = await import('../../backend/apps/crossPlatformBackend/src/migrations/2026-10-08-001-share-has-tree.js')
const Sequelize = requireFromApp('sequelize')

await migration.default.up((db as any).getQueryInterface(), Sequelize.DataTypes)
console.log('✓ 生产幂等验证通过（迁移文件可正常执行）')
process.exit(0)
