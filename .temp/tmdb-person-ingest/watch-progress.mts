/**
 * 收录进度监视（可重复执行，快照式）：
 * - cron_job 657428ac...（梁家辉触发器）lastRun 状态
 * - workflow_run def#39 的运行记录
 * - pan_crawl_task「TMDB 批量收录·梁家辉」任务行（批次/入库统计）
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-person-ingest/watch-progress.mts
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
const q = (sql: string, repl?: Record<string, unknown>) => (db as any).query(sql, { replacements: repl })

console.log('[监视时间]', new Date().toISOString())

// 1. 触发器状态
const [cron] = await q(`SELECT enabled, status, lastRunAt, lastRunStatus, lastRunMessage, runCount, nextRunAt FROM cron_job WHERE id = '657428acc9319cae216c742258a1459f'`)
console.log('\n[触发器]', JSON.stringify(cron?.[0]))

// 2. def#39 运行记录
const [runs] = await q(`SELECT id, status, error, totalDurationMs, createdAt, endedAt FROM workflow_run WHERE definitionId = 39 ORDER BY id DESC LIMIT 3`)
console.log('\n[def#39 运行]')
for (const r of runs ?? []) console.log(`  run#${r.id} [${r.status}] created=${r.createdAt} end=${r.endedAt} err=${String(r.error ?? '').slice(0,80)}`)

// 3. 最新 run 的步骤
const latest = (runs ?? [])[0]
if (latest) {
  const [steps] = await q(`SELECT id, nodeId, nodeName, status, output, error, durationMs, createdAt FROM workflow_run_step WHERE runId = :rid ORDER BY id DESC LIMIT 5`, { rid: latest.id })
  console.log('\n[最新 run 步骤]')
  for (const s of steps ?? []) {
    const out = typeof s.output === 'string' ? s.output.slice(0, 200) : JSON.stringify(s.output)?.slice(0, 200)
    console.log(`  [${s.status}] ${s.nodeName}: out=${out ?? '-'} err=${String(s.error ?? '').slice(0, 120)}`)
  }
}

// 4. 收录任务行
const [tasks] = await q(`SELECT id, remark, status, totalKeywords, processedKeywords, importedCount, duplicateCount, failCount, createdAt, updatedAt FROM pan_crawl_task WHERE remark LIKE '%梁家辉%' ORDER BY createdAt DESC LIMIT 5`)
console.log('\n[梁家辉收录任务行]')
for (const t of tasks ?? []) console.log(`  [${t.status}] ${t.remark} 处理${t.processedKeywords}/${t.totalKeywords} 入库${t.importedCount} 重复${t.duplicateCount} 失败${t.failCount} @${t.createdAt}`)
if (!(tasks ?? []).length) console.log('  （暂无任务行——收录轮尚未启动分批）')

process.exit(0)
