/**
 * 定时任务日志审计（一次性，只读）
 *
 * 维度（顺序输出 8 段报告）：
 *   1. 环境基准（DB NOW/UTC/session.tz/global.tz/库名/MySQL 版本）
 *   2. cron_job 启用状态（type 维度 + 详细）
 *   3. cron_log 最近 7 天按 jobType 汇总（成功/失败/取消/平均最大耗时）
 *   4. cron_log 最近 24h 失败 + 取消详情（任务名 + 错误信息 + 触发方式）
 *   5. 卡死任务检测（status=running 且 > 30 分钟）
 *   6. 连续失败检测（最近 10 次 scheduled，3+ 连败标 ⚠）
 *   7. app_log 最近 24h error/fatal 按 category 聚合 + Top 5 抽样
 *   8. 表大小（cron_log + app_log 实时，SET expiry=0）
 *
 * 用 raw mysql2/promise + raw SQL —— 绕过 sequelize-typescript 装饰器在 tsx 下的解析问题。
 *
 * 用法（cd 到 backend/apps/crossPlatformBackend）：
 *   npx tsx ../../../.temp/cron-log-audit/audit.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

// 强制指向远程腾讯云开发库（与 monitor.mts 一致）
process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const mysql = requireFromApp('mysql2/promise')

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  timezone: '+08:00',
  dateStrings: false
})

const q = async (sql: string, params?: any[]): Promise<any[]> => {
  const [rows] = await conn.query(sql, params)
  return rows as any[]
}

const fmtTime = (v: any) =>
  v ? new Date(v).toISOString().slice(0, 16).replace('T', ' ') : '(never)'

const fmtMs = (n: any) =>
  n == null ? '-' : n < 1000 ? `${n}ms` : `${(n / 1000).toFixed(1)}s`

const section = (title: string) => {
  console.log('\n' + '═'.repeat(78))
  console.log('█ ' + title)
  console.log('═'.repeat(78))
}

// 1. 环境基准
section('1. 环境基准')
const envBase = await q(`
  SELECT NOW() AS db_now, UTC_TIMESTAMP() AS db_utc,
    @@session.time_zone AS session_tz, @@global.time_zone AS global_tz,
    DATABASE() AS db_name, VERSION() AS mysql_ver
`)
console.table(envBase.map((r: any) => ({
  db_now: r.db_now,
  db_utc: r.db_utc,
  offset_now_vs_utc_h: `${Math.round((new Date(r.db_now).getTime() - new Date(r.db_utc).getTime()) / 3600000)}h`,
  session_tz: r.session_tz,
  global_tz: r.global_tz,
  db_name: r.db_name,
  mysql_ver: r.mysql_ver
})))

// 2. cron_job 启用状态
section('2. cron_job 启用状态（type 维度）')
const jobGroups = await q(`
  SELECT type, COUNT(*) AS total,
    SUM(CASE WHEN enabled=1 THEN 1 ELSE 0 END) AS enabled_count
  FROM cron_job GROUP BY type ORDER BY total DESC
`)
console.table(jobGroups.map((j: any) => ({
  type: j.type, total: j.total, enabled: j.enabled_count, disabled: j.total - j.enabled_count
})))

console.log('\n— 详细列表（id, name, type, enabled, schedule, lastRunAt, nextRunAt）')
const jobs = await q(`
  SELECT id, name, type, enabled, scheduleType,
    CASE WHEN scheduleType='cron' THEN schedule
         WHEN scheduleType='interval' THEN CONCAT(intervalValue,' ',intervalUnit)
         ELSE '-' END AS schedule_text,
    lastRunAt, nextRunAt
  FROM cron_job ORDER BY enabled DESC, type, name
`)
console.table(jobs.map((j: any) => ({
  id: j.id.slice(0, 8),
  name: j.name,
  type: j.type,
  enabled: j.enabled ? '✓' : '✗',
  schedule: j.schedule_text,
  lastRunAt: fmtTime(j.lastRunAt),
  nextRunAt: fmtTime(j.nextRunAt)
})))

// 3. cron_log 最近 7 天按 jobType 汇总
section('3. cron_log 最近 7 天按 jobType 汇总')
const stats = await q(`
  SELECT jobType,
    COUNT(*) AS total,
    SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) AS success,
    SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN status='canceled' THEN 1 ELSE 0 END) AS canceled,
    SUM(CASE WHEN status='running' THEN 1 ELSE 0 END) AS running,
    ROUND(AVG(CASE WHEN status='success' THEN duration END)) AS avgDurMs,
    MAX(CASE WHEN status='success' THEN duration END) AS maxDurMs,
    MAX(createdAt) AS lastRun
  FROM cron_log
  WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 7 DAY)
  GROUP BY jobType ORDER BY total DESC
`)
console.table(stats.map((s: any) => ({
  type: s.jobType,
  total: s.total,
  ok: s.success,
  fail: s.failed,
  canceled: s.canceled,
  running: s.running,
  avgDur: fmtMs(s.avgDurMs),
  maxDur: fmtMs(s.maxDurMs),
  lastRun: fmtTime(s.lastRun)
})))

// 4. cron_log 最近 24h 失败 + 取消详情
section('4. cron_log 最近 24h 失败/取消详情（前 30 条）')
const fails = await q(`
  SELECT jobName, jobType, status, errorMessage, startedAt, duration, triggerType
  FROM cron_log
  WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
    AND status IN ('failed', 'canceled')
  ORDER BY createdAt DESC LIMIT 30
`)
if (fails.length === 0) {
  console.log('（无失败/取消记录）')
} else {
  for (const f of fails) {
    console.log(`[${fmtTime(f.startedAt)}] ${f.jobName || f.jobType} (${f.triggerType}, ${fmtMs(f.duration)}) → ${f.status}`)
    console.log(`   ${(f.errorMessage || '(无错误信息)').toString().slice(0, 280).replace(/\n/g, ' ')}`)
  }
}

// 5. 卡死任务检测（只看近 30 天；10-08 commit b42682aa 修之前的脏数据已自然淘汰前不计）
section('5. 卡死任务（status=running 且 > 30 分钟；近 30 天，限 30 条）')
const stuck = await q(`
  SELECT jobName, jobType, startedAt, message,
    TIMESTAMPDIFF(SECOND, startedAt, NOW()) AS running_sec
  FROM cron_log
  WHERE status='running' AND startedAt IS NOT NULL
    AND TIMESTAMPDIFF(SECOND, startedAt, NOW()) > 1800
    AND startedAt >= DATE_SUB(NOW(), INTERVAL 30 DAY)
  ORDER BY running_sec DESC LIMIT 30
`)
const stuckTotal = await q(`
  SELECT COUNT(*) AS c FROM cron_log
  WHERE status='running' AND startedAt IS NOT NULL
    AND TIMESTAMPDIFF(SECOND, startedAt, NOW()) > 1800
`)
if (stuck.length === 0) {
  console.log('（近 30 天无卡死任务；数据库总残留僵尸：' + (stuckTotal[0]?.c || 0) + ' 条，多为 2026-08 旧任务的脏数据，10-08 commit b42682aa 已修）')
} else {
  console.log(`（近 30 天共 ${stuckTotal[0]?.c || 0} 条卡死 / 表内历史僵尸总数不计）`)
  console.table(stuck.map((s: any) => ({
    name: s.jobName, type: s.jobType, startedAt: fmtTime(s.startedAt),
    runningFor: `${Math.floor(s.running_sec / 60)}m`,
    message: (s.message || '').toString().slice(0, 60)
  })))
}

// 6. 连续失败检测
section('6. 连续失败检测（每个任务最近 10 次 scheduled，3+ 连败标 ⚠）')
const recentByJob = await q(`
  SELECT jobId, jobName, jobType, status, startedAt
  FROM cron_log
  WHERE triggerType='scheduled'
    AND createdAt >= DATE_SUB(NOW(), INTERVAL 30 DAY)
  ORDER BY jobId, startedAt DESC
`)
const byJob: Record<string, { jobName: string; jobType: string; statuses: string[] }> = {}
for (const r of recentByJob) {
  if (!byJob[r.jobId]) byJob[r.jobId] = { jobName: r.jobName, jobType: r.jobType, statuses: [] }
  if (byJob[r.jobId].statuses.length < 10) byJob[r.jobId].statuses.push(r.status)
}
const consecutive: any[] = []
for (const [id, info] of Object.entries(byJob)) {
  let run = 0
  for (const s of info.statuses) {
    if (s === 'failed') run++
    else break
  }
  if (run >= 3) consecutive.push({ id, ...info, consecutiveFails: run })
}
if (consecutive.length === 0) {
  console.log('（无连续 3+ 失败的任务）')
} else {
  for (const c of consecutive) {
    console.log(`⚠ [${c.jobType}] ${c.jobName} (id=${c.id.slice(0, 8)}) — 连续失败 ${c.consecutiveFails} 次`)
    console.log(`   最近执行序列: ${c.statuses.join(' → ')}`)
  }
}

// 7. app_log 最近 24h error/fatal 热点
section('7. app_log 最近 24h error/fatal 按 category top 20')
const errs = await q(`
  SELECT category, level, COUNT(*) AS c, MIN(createdAt) AS first, MAX(createdAt) AS last
  FROM app_log
  WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
    AND level IN ('error', 'fatal')
  GROUP BY category, level ORDER BY c DESC LIMIT 20
`)
if (errs.length === 0) {
  console.log('（无 error/fatal 记录）')
} else {
  console.table(errs.map((e: any) => ({
    category: e.category, level: e.level, count: e.c,
    first: fmtTime(e.first), last: fmtTime(e.last)
  })))

  // Top 5 category 各抽样 3 条最新消息
  for (const e of errs.slice(0, 5)) {
    const safeCat = e.category.replace(/'/g, "\\'")
    const samples = await q(
      `SELECT message FROM app_log
       WHERE category='${safeCat}' AND level='${e.level}'
         AND createdAt >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
       ORDER BY createdAt DESC LIMIT 3`
    )
    console.log(`\n  ▶ ${e.category} (${e.level}, ${e.c} 条) — 最新 3 条：`)
    for (const s of samples) {
      console.log(`    · ${s.message.toString().slice(0, 280).replace(/\n/g, ' ')}`)
    }
  }
}

// 8. 表大小（实时）
section('8. 表大小（cron_log + app_log，SET expiry=0 实时）')
await conn.query('SET SESSION information_schema_stats_expiry = 0')
const tableSizes = await q(
  `SELECT table_name AS tbl_name,
     (data_length + index_length) AS size_bytes,
     table_rows AS row_count
   FROM information_schema.tables
   WHERE table_schema = DATABASE()
     AND table_name IN ('cron_log', 'app_log')`
)
console.table((tableSizes || []).map((t: any) => ({
  table: t.tbl_name,
  sizeMB: (Number(t.size_bytes) / 1024 / 1024).toFixed(1),
  rows: Number(t.row_count).toLocaleString()
})))

console.log('\n✓ 审计完成')
await conn.end()
process.exit(0)
