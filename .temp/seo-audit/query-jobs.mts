/**
 * SEO 相关定时任务/工作流只读审计（2026-11-20）
 *
 * 目的：核实生产库 cron_job / workflow_definition 里 seoPush 的调度配置
 * （是否启用、cron 表达式、绑定的工作流定义）。
 * 只读。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/seo-audit/query-jobs.mts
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

async function q<T = any>(sql: string): Promise<T> {
  const [rows] = await sequelize.query(sql)
  return rows as T
}

async function main() {
  // 表结构探查
  const tables = await q<Array<{ TABLE_NAME: string }>>(
    `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = '${env.DATABASE_NAME}'
     AND (TABLE_NAME LIKE '%cron%' OR TABLE_NAME LIKE '%workflow%')`
  )
  console.log('相关表:', tables.map((t) => t.TABLE_NAME).join(', '), '\n')

  if (tables.some((t) => t.TABLE_NAME === 'cron_job')) {
    const jobs = await q<Array<any>>(
      `SELECT * FROM cron_job ORDER BY id`
    )
    console.log('=== cron_job 全量 ===')
    jobs.forEach((r) => {
      const cfg = String(r.config || '').slice(0, 200)
      console.log(
        `  id=${r.id} type=${r.type} name=${r.name} enabled=${r.enabled} cron=${r.cronExpression || r.cron || '-'} ` +
          `lastStatus=${r.lastRunStatus || '-'} lastAt=${r.lastRunAt || '-'} nextAt=${r.nextRunAt || '-'}`
      )
      console.log(`      config: ${cfg}`)
    })
  }

  if (tables.some((t) => t.TABLE_NAME === 'workflow_definition')) {
    const wfs = await q<Array<any>>(
      `SELECT id, name, enabled, description FROM workflow_definition`
    )
    console.log('\n=== workflow_definition ===')
    wfs.forEach((r) => console.log(`  id=${r.id} enabled=${r.enabled} name=${r.name} | ${String(r.description || '').slice(0, 100)}`))

    // 找 seo 相关工作流定义全文
    const seoWf = await q<Array<any>>(
      `SELECT id, name, definition FROM workflow_definition WHERE name LIKE '%seo%' OR name LIKE '%SEO%' OR definition LIKE '%seoPush%'`
    )
    console.log('\n=== 含 seo 的工作流定义 ===')
    seoWf.forEach((r) => {
      console.log(`  --- id=${r.id} name=${r.name} ---`)
      console.log(String(r.definition).slice(0, 2500))
    })
  }

  await sequelize.close()
}

main().catch((e) => {
  console.error('审计失败:', e.message)
  process.exit(1)
})
