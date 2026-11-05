/**
 * 一次性收录任务装配（生产库直写，幂等）：
 * 1. 插入工作流定义「TMDB按演员收录·梁家辉（一次性）」：start → tmdbIngestRound(personName=梁家辉, movie, 2批×90) → output
 * 2. 插入 cron_job(workflowTrigger, interval 10min) 指向该定义 —— 容器重启后 scheduler 自动捞起，
 *    每轮跑完冷却+库存过滤天然收敛（pendingCount=0 自动空转），收尾由 disable-one-shot.mts 禁用。
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-person-ingest/setup-one-shot.mts
 */
import crypto from 'node:crypto'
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

const DEF_NAME = 'TMDB按演员收录·梁家辉（一次性）'
const CRON_NAME = '按演员收录·梁家辉 一次性触发'
const SYSTEM_USER = '8f2bcbad984c4c01943e742e6606a046' // 抄生产现有 workflowTrigger 行的 createdBy（系统口径）

// ---- 幂等检查 ----
const [existDef] = await q(`SELECT id FROM workflow_definition WHERE name = :n`, { n: DEF_NAME })
if ((existDef ?? []).length > 0) {
  console.log(`[skip] 定义已存在 #${existDef[0].id}（幂等，不重复插入）；如需重装配请先手工清理`)
  process.exit(0)
}

// ---- 1. 插入工作流定义（结构 1:1 抄生产 #24 tmdbIngest 定义模板）----
const nodes = [
  { id: 'start', name: '开始', type: 'start', config: {}, position: { x: 0, y: 200 } },
  {
    id: 'a',
    name: 'TMDB 按演员收录轮（梁家辉）',
    type: 'tmdbIngestRound',
    config: { catalogType: 'movie', personName: '梁家辉', targetTotal: 5000, batchBudget: 2, batchSize: 90, skipIfRunning: true },
    position: { x: 180, y: 200 }
  },
  {
    id: 'out',
    name: '输出结果',
    type: 'output',
    config: { mapping: 'skipped={{a.skipped}}\nmessage={{a.message}}\nimported={{a.imported}}\nduplicate={{a.duplicate}}\nfailed={{a.failed}}' },
    position: { x: 360, y: 200 }
  }
]
const edges = [
  { id: 'e-start-a', source: 'start', target: 'a' },
  { id: 'e-a-out', source: 'a', target: 'out' }
]
const [insDef] = await q(
  `INSERT INTO workflow_definition (name, description, nodes, edges, settings, enabled, createdAt, updatedAt)
   VALUES (:name, :description, :nodes, :edges, NULL, 1, NOW(), NOW())`,
  {
    name: DEF_NAME,
    description: '按演员（梁家辉）一次性收录：tmdbIngestRound personName 能力，2批×90 预算；interval 10min 自动续跑，收敛后由 .temp/tmdb-person-ingest/disable-one-shot.mts 禁用',
    nodes: JSON.stringify(nodes),
    edges: JSON.stringify(edges)
  }
)
const defId = insDef?.insertId
console.log(`[ok] 工作流定义已插入 #${defId}`)

// ---- 2. 插入 cron_job（workflowTrigger，interval 10 分钟，立即到点）----
const cronId = crypto.randomBytes(16).toString('hex')
await q(
  `INSERT INTO cron_job (id, name, type, description, schedule, scheduleType, intervalValue, intervalUnit, randomDelayMin, randomDelayMax, config, enabled, status, nextRunAt, runCount, successCount, failCount, createdBy, createdAt, updatedAt)
   VALUES (:id, :name, 'workflowTrigger', :description, NULL, 'interval', 10, 'minute', 0, 0, :config, 1, 'idle', NOW(), 0, 0, 0, :createdBy, NOW(), NOW())`,
  {
    id: cronId,
    name: CRON_NAME,
    description: '梁家辉按演员收录触发器：每 10 分钟拉起定义（running 互斥自动跳过），收录收敛后禁用',
    config: JSON.stringify({ definitionId: defId }),
    createdBy: SYSTEM_USER
  }
)
console.log(`[ok] cron_job 已插入 ${cronId}（interval 10min，nextRunAt=NOW）`)
console.log(`[next] push 空提交触发部署重启容器 → scheduler init 捞起本任务自动执行`)
process.exit(0)
