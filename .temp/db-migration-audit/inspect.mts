/**
 * 只读审计：本地库 schema 与迁移基线现状
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/db-migration-audit/inspect.mts
 * 不写库、不打印任何 env 密钥。
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const appDir = path.resolve(process.cwd())
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { Sequelize } = appRequire('sequelize')

function parseEnv(file: string): Record<string, string> {
  const text = readFileSync(file, 'utf8')
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((line: string) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
      .map((line: string) => {
        const idx = line.indexOf('=')
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()]
      })
  )
}

const env = parseEnv(path.join(appDir, '.env'))
const seq = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
  dialect: 'mysql',
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  logging: false,
  timezone: '+08:00'
})

const TABLES = [
  'user',
  'permissions',
  'role_permissions',
  'share',
  'share_film',
  'share_item',
  'resume',
  'blog_article',
  'schema_migrations'
]

async function main() {
  await seq.authenticate()
  const result: Record<string, unknown> = {
    database: env.DATABASE_NAME,
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT),
    tables: {}
  }

  for (const table of TABLES) {
    const [existsRows] = await seq.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table`,
      { replacements: { table } }
    )
    const exists = (existsRows as unknown[]).length > 0
    if (!exists) {
      ;(result.tables as Record<string, unknown>)[table] = { exists: false }
      continue
    }
    const [cols] = await seq.query(
      `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table ORDER BY ORDINAL_POSITION`,
      { replacements: { table } }
    )
    const [idx] = await seq.query(
      `SELECT INDEX_NAME, COLUMN_NAME, NON_UNIQUE FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
      { replacements: { table } }
    )
    const [[countRow]] = await seq.query(`SELECT COUNT(*) AS c FROM \`${table}\``)
    ;(result.tables as Record<string, unknown>)[table] = {
      exists: true,
      count: Number((countRow as { c: number }).c),
      columns: cols,
      indexes: idx
    }
  }

  const [permSample] = await seq.query(`SELECT * FROM \`permissions\` ORDER BY id LIMIT 8`)
  result.permissionSample = permSample
  const [dupCodes] = await seq.query(
    `SELECT name, COUNT(*) AS c FROM \`permissions\` GROUP BY name HAVING c > 1 LIMIT 20`
  )
  result.duplicateLegacyNames = dupCodes
  const [types] = await seq.query(
    `SELECT type, COUNT(*) AS c FROM \`permissions\` GROUP BY type ORDER BY type`
  )
  result.permissionTypeDistribution = types

  process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  await seq.close()
}

main().catch(async err => {
  process.stderr.write(`审计失败: ${err instanceof Error ? err.message : String(err)}\n`)
  await seq.close().catch(() => undefined)
  process.exit(1)
})
