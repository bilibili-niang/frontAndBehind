/**
 * 生产库探测（.temp 直连先例口径：122.51.117.18:23303 admin_project）
 * 目标：确认 workflow 表存在（真生产库）、容器存活（app_log 最后写入）、抄 TMDB 定义与 cron 模板
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-person-ingest/probe-prod.mts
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

// 远程生产库（.temp 直连脚本先例同款）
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
console.log('[db] 生产库连接成功')

const q = (sql: string, repl?: Record<string, unknown>) => (db as any).query(sql, { replacements: repl })

// 1. workflow 表存在性
const [wfTables] = await q(`SHOW TABLES LIKE '%workflow%'`)
console.log('\n[workflow 表]', JSON.stringify(wfTables))

// 2. TMDB 相关定义（抄模板）
const [defs] = await q(`SELECT id, name, enabled, createdAt FROM workflow_definition ORDER BY id DESC LIMIT 30`)
console.log('\n=== 生产工作流定义（最近30）===')
for (const d of defs ?? []) console.log(`#${d.id} [enabled=${d.enabled}] ${d.name} :: ${d.createdAt}`)

const tmdbDef = (defs ?? []).find((d: any) => /tmdb|收录/i.test(d.name))
if (tmdbDef) {
  const [detail] = await q(`SELECT id, name, description, nodes, edges, settings, enabled FROM workflow_definition WHERE id = :id`, { id: tmdbDef.id })
  console.log('\n=== TMDB 定义详情（模板）===')
  console.log(JSON.stringify(detail?.[0], null, 2).slice(0, 4000))
}

// 3. cron_job 里 workflowTrigger 行（格式模板）
const [crons] = await q(`SELECT * FROM cron_job WHERE type = 'workflowTrigger' LIMIT 2`)
console.log('\n=== cron_job workflowTrigger 样例 ===')
for (const c of crons ?? []) console.log(JSON.stringify(c, null, 2))

// 4. cron_job 全列
const [cols] = await q(`SHOW COLUMNS FROM cron_job`)
console.log('\n=== cron_job 列 ===')
console.log((cols ?? []).map((c: any) => `${c.Field}(${c.Type})`).join(', '))

// 5. 容器存活：app_log / cron_log 最后写入时间
try {
  const [lastLog] = await q(`SELECT createdAt FROM app_log ORDER BY id DESC LIMIT 1`)
  console.log('\n[app_log 最后写入]', lastLog?.[0]?.createdAt)
} catch { console.log('\n[app_log] 查询失败') }
try {
  const [lastCron] = await q(`SELECT id, jobName, level, message, createdAt FROM cron_log ORDER BY id DESC LIMIT 3`)
  console.log('\n[cron_log 最后3条]')
  for (const r of lastCron ?? []) console.log(`  ${r.createdAt} [${r.level}] ${r.jobName}: ${String(r.message).slice(0, 80)}`)
} catch { console.log('[cron_log] 查询失败') }

// 6. 收录任务行现状（生产）
const [tasks] = await q(`SELECT id, remark, status, importedCount, createdAt FROM pan_crawl_task WHERE remark LIKE 'TMDB 批量收录%' ORDER BY id DESC LIMIT 3`)
console.log('\n[生产 TMDB 收录任务行]')
for (const t of tasks ?? []) console.log(`  #${t.id} [${t.status}] ${t.remark} 入库${t.importedCount} @${t.createdAt}`)

process.exit(0)
