/**
 * cron_config 只读探查（2026-11-20）
 * 目的：确认生产库是否已有 sitemap_snapshot 物化快照，以及现有 key 清单。
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const appDir = path.resolve(process.cwd())
const req = createRequire(path.join(appDir, 'package.json'))
const { Sequelize } = req('sequelize')

const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env: Record<string, string> = {}
for (const line of envText.split(/\r?\n/)) {
  if (/^[A-Za-z_]+=/.test(line)) {
    const i = line.indexOf('=')
    env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
}

const sequelize = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
  dialect: 'mysql',
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  logging: false
})

async function main() {
  const [cols] = await sequelize.query('SHOW COLUMNS FROM cron_config')
  console.log('cron_config 列:', (cols as any[]).map((c) => c.Field).join(', '))

  const [rows] = await sequelize.query('SELECT * FROM cron_config')
  const list = rows as any[]
  console.log(`行数: ${list.length}`)
  for (const r of list) {
    const keys = Object.keys(r)
    const keyCol = keys.find((k) => /key/i.test(k))!
    const valCol = keys.find((k) => /value|json|config/i.test(k))!
    console.log(`  - ${r[keyCol]} | len=${String(r[valCol] ?? '').length}`)
  }

  await sequelize.close()
}

main().catch((e) => {
  console.error('失败:', e.message)
  process.exit(1)
})
