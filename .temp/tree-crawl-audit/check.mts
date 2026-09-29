/**
 * 文件树主动获取链路 · 生产配置核查脚本（2026-09-29，只读）
 *
 * 背景：用户反馈「主动获取文件树的逻辑，每次只获取一个？」——
 * 本脚本连生产库（.env 的 DATABASE_*，即 admin_project）核查三件事：
 *   1. cron_job 表里文件树相关任务的实际启用状态/调度频率/配置参数
 *      （treeRefresh 的 batchCount 实配、shareHealth/shareMaintain/panCrawl/linkCheck 的频率）
 *   2. share 表的无树存量：总资源数、无树数（fileTree 整列 NULL 或 tree=JSON null）、
 *      活链无树数（noTree 批刷的目标集，与 findNoTreeRows 口径一致）
 *   3. cron 执行日志里 treeRefresh 最近跑没跑过、每批实际处理量
 *
 * 纯 SELECT/SHOW，零写入。跑法（cwd 必须在 app 目录，createRequire 才能解析 pnpm 依赖）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/tree-crawl-audit/check.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
// cwd = backend/apps/crossPlatformBackend（跑法约定），app 依赖从那里解析
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env' })

const mysql = requireFromApp('mysql2/promise') as typeof import('mysql2/promise')

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  // 用户名键是 USER_NAME（与 config/db.ts 同源，.env 无 DATABASE_USER 键）
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  connectTimeout: 10_000,
})

const q = async (sql: string) => (await conn.query(sql))[0] as any[]

try {
  console.log('=== 1. cron_job 表文件树相关任务实际配置（SELECT * 动态列） ===')
  const allJobs = await q(`SELECT type, name, enabled FROM cron_job ORDER BY type`)
  console.log(`全表 ${allJobs.length} 行：`)
  for (const j of allJobs) console.log(`  - [${j.enabled ? '启用' : '停用'}] ${j.type} | ${j.name}`)
  const jobs = await q(
    `SELECT * FROM cron_job WHERE type IN ('treeRefresh','shareHealth','shareMaintain','panCrawl')
     ORDER BY type`
  )
  const SKIP_KEYS = new Set(['id', 'createdAt', 'created_at', 'updatedAt', 'updated_at'])
  for (const j of jobs) {
    console.log(`--- ${j.type}（${j.name}）---`)
    for (const [k, v] of Object.entries(j)) {
      if (SKIP_KEYS.has(k)) continue
      const s = v === null ? 'null' : typeof v === 'object' ? JSON.stringify(v) : String(v)
      console.log(`    ${k} = ${s.slice(0, 160)}`)
    }
  }

  console.log('\n=== 2. share 表无树存量（生产库，列名驼峰） ===')
  const total = await q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL`)
  const noTree = await q(
    `SELECT COUNT(*) AS n FROM share
     WHERE deletedAt IS NULL
       AND linkStatus IN (1, 0)
       AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') = CAST('null' AS JSON))`
  )
  const noTreeLive = await q(
    `SELECT COUNT(*) AS n FROM share
     WHERE deletedAt IS NULL
       AND linkStatus = 1
       AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') = CAST('null' AS JSON))`
  )
  console.log(`- 资源总数（未软删）: ${total[0]?.n}`)
  console.log(`- 无树资源数（含未检测）: ${noTree[0]?.n}`)
  console.log(`- 活链无树数（noTree 批刷目标集）: ${noTreeLive[0]?.n}`)

  console.log('\n=== 3. cron_log 最近文件树任务执行记录（动态列） ===')
  const logRows = await q(
    `SELECT * FROM cron_log ORDER BY id DESC LIMIT 300`
  ).catch(() => [])
  const treeLogs = logRows.filter((l: any) =>
    ['treeRefresh', 'fileTree', 'file-tree'].some((k) =>
      Object.values(l).some((v) => typeof v === 'string' && v.includes(k))))
  if (treeLogs.length === 0) console.log('- 近 300 条 cron_log 无文件树相关记录')
  for (const l of treeLogs.slice(0, 6)) {
    console.log(`- ${JSON.stringify(l).slice(0, 220)}`)
  }
} finally {
  await conn.end()
}
