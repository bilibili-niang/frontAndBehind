/**
 * 侦察：查 admin_project 库中现有 TMDB 工作流定义（graph 模板）与 workflowTrigger 任务行（cron_job 模板）
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-person-ingest/inspect.mts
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
const fileUrl = (rel: string) => {
  const m = rel.match(/crossPlatformBackend\/(src\/.+)$/)
  return pathToFileURL(resolve(APP_ROOT, m ? m[1] : rel))
}

const db = (await import(fileUrl('src/config/db.ts'))).default
await db.authenticate()
console.log('[db] connected:', process.env.DATABASE_NAME)

// 1. 现有 TMDB 相关工作流定义
const [defs] = (await (db as any).query(
  `SELECT id, name, description, enabled, createdAt FROM workflow_definition ORDER BY id`
)) as [any[], any?]
console.log('\n=== 全部工作流定义 ===')
for (const d of defs ?? []) console.log(`#${d.id} [enabled=${d.enabled}] ${d.name} :: ${String(d.description || '').slice(0, 60)}`)

// 2. TMDB 定义完整 graph（抄模板用）
const tmdbDef = (defs ?? []).find((d: any) => /tmdb|收录/i.test(d.name))
if (tmdbDef) {
  const [rows] = (await (db as any).query(
    `SELECT id, name, graph, triggers, config FROM workflow_definition WHERE id = :id`,
    { replacements: { id: tmdbDef.id } }
  )) as [any[], any?]
  console.log('\n=== TMDB 定义详情 ===')
  console.log(JSON.stringify(rows?.[0], null, 2))
}

// 3. cron_job 表结构样例（workflowTrigger 行）
const [crons] = (await (db as any).query(
  `SELECT * FROM cron_job WHERE type = 'workflowTrigger' LIMIT 2`
)) as [any[], any?]
console.log('\n=== cron_job workflowTrigger 样例 ===')
for (const c of crons ?? []) console.log(JSON.stringify(c, null, 2))

// 4. cron_job 全列名（建行用）
const [cols] = (await (db as any).query(`SHOW COLUMNS FROM cron_job`)) as [any[], any?]
console.log('\n=== cron_job 列 ===')
console.log((cols ?? []).map((c: any) => `${c.Field}(${c.Type},${c.Null === 'YES' ? '可空' : c.Default !== null ? `默认${c.Default}` : '非空'})`).join('\n'))

process.exit(0)
