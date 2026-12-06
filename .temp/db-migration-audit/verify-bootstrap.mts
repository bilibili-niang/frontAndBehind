/**
 * 启动链验证：只调用 initDatabase()，不启动 Koa / 不触发爬虫与 LLM。
 * 运行：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=local dotenv -e .env -- npx tsx --tsconfig tsconfig.json ../../../.temp/db-migration-audit/verify-bootstrap.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const appDir = process.cwd()
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { addAliases } = appRequire('module-alias')
addAliases({ '@': path.join(appDir, 'src') })

const { initDatabase } = await import(
  pathToFileURL(path.join(appDir, 'src/utils/database-check.ts')).href
) as { initDatabase: () => Promise<void> }

const seq = (await import(pathToFileURL(path.join(appDir, 'src/config/db.ts')).href)).default as any

async function main() {
  const [beforeRows] = await seq.query('SELECT COUNT(*) AS c FROM `schema_migrations`')
  const before = (beforeRows as Array<{ c: number }>)[0].c
  await initDatabase()
  const [afterRows] = await seq.query('SELECT COUNT(*) AS c FROM `schema_migrations`')
  const after = (afterRows as Array<{ c: number }>)[0].c
  const [permissions] = await seq.query(
    'SELECT COUNT(*) AS c, SUM(CASE WHEN code IS NULL OR code = "" THEN 1 ELSE 0 END) AS emptyCode FROM `permissions`'
  )
  process.stdout.write(
    `\n[验证] 迁移记录 ${before} → ${after}\n` +
    `[验证] permissions 总数 ${(permissions as Array<{ c: number; emptyCode: number }>)[0].c}，` +
    `空 code ${(permissions as Array<{ c: number; emptyCode: number }>)[0].emptyCode}\n`
  )

  // 验证旧列 displayName/action 删除后，权限收集器 upsert 新码不再被 NOT NULL 无默认值阻断
  const rollbackMarker = Object.assign(new Error('rollback'), { __rollback: true })
  await seq.transaction(async (tx: any) => {
    await seq.query(`
      INSERT INTO permissions (id, createdAt, updatedAt, code, name, type, module, source, status, sortOrder)
      VALUES (UUID(), NOW(), NOW(), '__probe__:temp', '__probe__:temp', 4, '__probe__', 1, 1, 0)
    `, { transaction: tx })
    throw rollbackMarker
  }).catch((err: any) => { if (err !== rollbackMarker) throw err })
  const [finalPermissions] = await seq.query("SELECT COUNT(*) AS c FROM `permissions` WHERE code = '__probe__:temp'")
  process.stdout.write(`[验证] 新权限码可插入且已回滚：残留 ${(finalPermissions as Array<{ c: number }>)[0].c} 行\n`)
  await seq.close()
}

main().catch(async err => {
  process.stderr.write(`启动链验证失败: ${err instanceof Error ? err.stack : String(err)}\n`)
  await seq.close().catch(() => undefined)
  process.exit(1)
})
