/**
 * 收录收敛后收尾（幂等可重复执行）：禁用梁家辉一次性触发器 + 禁用一次性工作流定义
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-person-ingest/disable-one-shot.mts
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

// 1. 先看收录结果再禁用
const [tasks] = await q(`SELECT remark, status, processedKeywords, totalKeywords, importedCount, duplicateCount, failCount FROM pan_crawl_task WHERE remark LIKE '%梁家辉%' ORDER BY createdAt DESC LIMIT 5`)
console.log('[收录任务行终态]')
for (const t of tasks ?? []) console.log(`  [${t.status}] ${t.remark} 处理${t.processedKeywords}/${t.totalKeywords} 入库${t.importedCount} 重复${t.duplicateCount} 失败${t.failCount}`)
const [runs] = await q(`SELECT id, status, error, createdAt, endedAt FROM workflow_run WHERE definitionId = 39 ORDER BY id DESC LIMIT 3`)
console.log('\n[def#39 运行终态]')
for (const r of runs ?? []) console.log(`  run#${r.id} [${r.status}] ${r.createdAt} ~ ${r.endedAt} err=${String(r.error ?? '').slice(0, 100)}`)

// 2. 禁用触发器（软删对齐先例：deletedAt 置时 + enabled=0）
await q(`UPDATE cron_job SET enabled = 0, deletedAt = NOW() WHERE id = '657428acc9319cae216c742258a1459f' AND deletedAt IS NULL`)
console.log('\n[ok] 触发器 657428acc9319cae216c742258a1459f 已禁用（enabled=0, deletedAt=NOW）')

// 3. 禁用一次性定义（保留记录可读，不再被 workflowTrigger 拉起）
await q(`UPDATE workflow_definition SET enabled = 0 WHERE id = 39`)
console.log('[ok] 定义 #39 已禁用（enabled=0，运行历史保留可读）')
process.exit(0)
