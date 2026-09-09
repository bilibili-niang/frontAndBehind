/** 一次性 runner：手动执行 2026-09-09-001 share.recoveryPages migration（幂等，可重复跑） */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const dotenv = backendRequire('dotenv')
// 先加载远程库 .env（NODE_ENV 留空走 local，连 admin_project@远程；勿设 development=本地 birthdayDb）
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
await import('../../backend/apps/crossPlatformBackend/src/config/db')
const seq = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default
const migration = (await import('../../backend/apps/crossPlatformBackend/src/migrations/2026-09-09-001-share-recovery-pages.ts')).default
const seqPkg = await import('../../backend/node_modules/sequelize/index.js')
const DataTypes = (seqPkg as any).default?.DataTypes ?? (seqPkg as any).DataTypes
await migration.up(seq.getQueryInterface(), DataTypes)
const [cols]: any = await seq.query("SHOW COLUMNS FROM share LIKE 'recoveryPages'")
console.log('列校验:', cols.length > 0 ? 'recoveryPages 已存在 OK' : '未建出 FAIL')
process.exit(0)
