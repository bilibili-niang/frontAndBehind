/**
 * 容器健康侦察：cron_logs/workflow_run/cron_job 调度全景——判断 admin-prod 容器当前死活
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-person-ingest/probe-health.mts
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

function findAppRoot(): string {
  const scriptDir = import.meta.url ? dirname(fileURLToPath(import.meta.url)) : process.cwd()
  const candidates: string[] = []
  let dir = scriptDir
  for (let i = 0; i < 6; i++) {
    candidates.push(resolve(dir, 'backend/apps/crossPlatformBackend'), resolve(dir, 'apps/crossPlatformBackend'), dir)
    dir = dirname(dir)
  }
  for (const c of candidates) {
    if (fs.existsSync(resolve(c, 'src/config/db.ts'))) return c
  }
  throw new Error(`找不到 crossPlatformBackend 根`)
}
const APP_ROOT = findAppRoot()
const requireApp = createRequire(resolve(APP_ROOT, 'package.json'))
requireApp('dotenv').config({ path: resolve(APP_ROOT, '.env') })
process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const fileUrl = (rel: string) => {
  const m = rel.match(/crossPlatformBackend\/(src\/.+)$/)
  return pathToFileURL(resolve(APP_ROOT, m ? m[1] : rel))
}
const db = (await import(fileUrl('src/config/db.ts'))).default
await db.authenticate()
console.log('[db] 生产库连接成功 @', new Date().toISOString())
const q = (sql: string, repl?: Record<string, unknown>) => (db as any).query(sql, { replacements: repl })

// 1. 日志类表名
const [logTables] = await q(`SHOW TABLES LIKE '%log%'`)
console.log('\n[日志类表]', JSON.stringify(logTables))

// 2. cron_logs 最后 5 条（调度器活动）
try {
  const [rows] = await q(`SELECT id, jobId, jobName, level, message, createdAt FROM cron_logs ORDER BY id DESC LIMIT 5`)
  console.log('\n[cron_logs 最后5条]')
  for (const r of rows ?? []) console.log(`  ${r.createdAt} [${r.level}] ${r.jobName}: ${String(r.message).slice(0, 100)}`)
} catch (e: any) { console.log('[cron_logs]', e.message) }

// 3. workflow_run 最后 3 条（引擎活动）
try {
  const [runs] = await q(`SELECT id, definitionId, status, createdAt, finishedAt FROM workflow_run ORDER BY id DESC LIMIT 3`)
  console.log('\n[workflow_run 最后3条]')
  for (const r of runs ?? []) console.log(`  #${r.id} def#${r.definitionId} [${r.status}] start=${r.createdAt} end=${r.finishedAt}`)
} catch (e: any) { console.log('[workflow_run]', e.message) }

// 4. cron_job 调度全景（enabled=1 且未删）
const [jobs] = await q(`SELECT name, intervalValue, intervalUnit, enabled, status, lastRunAt, nextRunAt FROM cron_job WHERE enabled = 1 AND deletedAt IS NULL ORDER BY nextRunAt`)
console.log('\n[enabled cron_job 全景]')
for (const j of jobs ?? []) console.log(`  next=${j.nextRunAt ?? '-'} last=${j.lastRunAt ?? '-'} ${j.name}`)

// 5. 现在数据库时间（对齐时区）
const [now] = await q(`SELECT NOW() AS now`)
console.log('\n[DB NOW]', now?.[0]?.now)

process.exit(0)
