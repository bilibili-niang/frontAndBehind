/** 附属验证：findNoTreeRows 新口径实跑（Sequelize 生成 SQL + 捞行校验，只读 findAll） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(dir, '../../backend/apps/crossPlatformBackend')
const req = createRequire(path.resolve(appDir, 'package.json'))
req('dotenv').config({ path: path.resolve(appDir, '.env.development') })
process.chdir(appDir)
const { pathToFileURL } = await import('node:url')
const { default: db } = await import(pathToFileURL(path.resolve(appDir, 'src/config/db.ts')).href)
const { default: ShareRepository } = await import(pathToFileURL(path.resolve(appDir, 'src/repository/ShareRepository.ts')).href)
const repo = new ShareRepository()
const rows = await repo.findNoTreeRows(undefined, 500)
const plain = rows.map((r: any) => r.get({ plain: true }))
const allPureNull = plain.every((r: any) => r.fileTree === null)
console.log(`捞出 ${plain.length} 条（上限 500）`)
console.log(`fileTree 全为纯 NULL: ${allPureNull}`)
console.log(`队头 3 条 createdAt: ${plain.slice(0, 3).map((r: any) => String(r.createdAt).slice(0, 10)).join(', ')}`)
console.log(`平台分布: ${JSON.stringify(plain.reduce((a: any, r: any) => ({ ...a, [r.platform]: (a[r.platform] || 0) + 1 }), {}))}`)
await (db as any).sequelize?.close?.().catch?.(() => {})
await (db as any).close?.().catch?.(() => {})
process.exit(0)
