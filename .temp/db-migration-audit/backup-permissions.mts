/**
 * 迁移前只读备份：permissions 全量 + role_permissions 全量 → .log/*.json
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/db-migration-audit/backup-permissions.mts
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

const appDir = process.cwd()
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { Sequelize } = appRequire('sequelize')

function parseEnv(file: string): Record<string, string> {
  return Object.fromEntries(
    readFileSyncSafe(file)
      .split(/\r?\n/)
      .filter((line: string) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
      .map((line: string) => {
        const idx = line.indexOf('=')
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()]
      })
  )
}

function readFileSyncSafe(file: string): string {
  return appRequire('node:fs').readFileSync(file, 'utf8')
}

const env = parseEnv(path.join(appDir, '.env'))
const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
  dialect: 'mysql',
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  logging: false,
  timezone: '+08:00'
})

async function main() {
  const [permissions] = await seq.query('SELECT * FROM `permissions` ORDER BY id')
  const [rolePermissions] = await seq.query('SELECT * FROM `role_permissions` ORDER BY id')
  const logDir = path.resolve(appDir, '../../../.log')
  writeFileSync(
    path.join(logDir, 'permissions-before-alignment.json'),
    JSON.stringify(permissions, null, 2) + '\n'
  )
  writeFileSync(
    path.join(logDir, 'role-permissions-before-alignment.json'),
    JSON.stringify(rolePermissions, null, 2) + '\n'
  )
  process.stdout.write(`备份完成：permissions ${(permissions as unknown[]).length} 行，role_permissions ${(rolePermissions as unknown[]).length} 行\n`)
  await seq.close()
}

main().catch(async err => {
  process.stderr.write(`备份失败: ${err instanceof Error ? err.message : String(err)}\n`)
  await seq.close().catch(() => undefined)
  process.exit(1)
})
