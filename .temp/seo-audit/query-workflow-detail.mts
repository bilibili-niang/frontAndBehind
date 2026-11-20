/**
 * SEO 工作流定义与触发配置只读审计（2026-11-20）
 *
 * 目的：查 workflow_definition id=23（SEO 推送工作流）的节点定义，
 * 以及 cron_job id=c9ee2460... 的 config（engines 列表）。
 * 只读。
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
  const wf = await q<Array<any>>(`SELECT id, name, nodes FROM workflow_definition WHERE id = 23`)
  console.log('=== workflow_definition id=23 ===')
  if (wf[0]) {
    console.log(wf[0].name)
    console.log(JSON.stringify(String(wf[0].nodes), null, 2).slice(0, 4000))
  }

  const job = await q<Array<any>>(
    `SELECT id, name, enabled, config, schedule, scheduleType, config FROM cron_job WHERE id = 'c9ee2460fc0d4e33af71a431d263ef74'`
  )
  console.log('\n=== cron_job seoPush 工作流触发 ===')
  if (job[0]) {
    console.log(JSON.stringify(job[0], null, 2))
  }

  // 旧 seoPush 内置任务（enabled=0）
  const old = await q<Array<any>>(`SELECT id, name, enabled, config, schedule, scheduleType, config FROM cron_job WHERE type = 'seoPush'`)
  console.log('\n=== type=seoPush 的 cron_job ===')
  old.forEach((r) => console.log(JSON.stringify(r, null, 2)))

  await sequelize.close()
}

main().catch((e) => {
  console.error('审计失败:', e.message)
  process.exit(1)
})
