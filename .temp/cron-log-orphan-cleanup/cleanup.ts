/**
 * cron_log 孤儿 running 行一次性清理（2026-11-13）
 *
 * 根因（已修，见 src/service/Cron/CronLogger.ts）：
 *   scheduler.executeJob 建 running 行（uuid32 主键）后又调 logCron({level:'start'})，
 *   后者再建一行（jobId前缀+base36时间戳 主键）。finishExecution 只 update 前者，
 *   后者永久卡在 status='running'。生产实测 18963 条，连带 4 个可见问题：
 *     ① 日志列表每次运行重复 2 条
 *     ② getLiveProgress 永远显示「执行中 · 已运行 N」
 *     ③ alertCheck 连败计数被孤儿 running 打断（阈值 3 永远数不到）
 *     ④ getStats totalRuns 膨胀约 2 倍、successRate 失真
 *
 * 本脚本清两类行：
 *   A. 孤儿（logCron 建）：id 非 32位hex 且 LEFT(id,16)=LEFT(jobId,16) —— 识别规则实测 100% 命中
 *      这些行从未有过结果、也不会再被 update，属纯垃圾
 *   B. 崩溃残留（调度器建，uuid32）：进程中断未收到完成回写。全部 >24h（无进行中）。
 *      保留会污染 getLiveProgress 与 getStats；处理口径对齐 cron_job 的 resetRunning
 *      （重启把僵死 running 重置为中性态，不记作 failed，避免虚增 failCount 触发误告警）
 *
 * 安全阈值：A >10min、B >1h 才删——防误删进行中行（本机 dev 后端与生产容器共写同一库，
 * 启动期无差别清理会误杀另一进程的活行，同 RunEngine.recoverStaleRuns 14:12 误杀实证）。
 *
 * ⚠ 必须先部署 CronLogger 修复再跑本脚本，否则孤儿边清边涨。
 * 幂等：重复执行只删符合条件的行。
 *
 * 运行（只读评估 + 删除一体，默认先 dry-run）：
 *   cd backend/apps/crossPlatformBackend
 *   ../../node_modules/.bin/tsx ../../../.temp/cron-log-orphan-cleanup/cleanup.ts --apply
 */
const HOST = process.env.CLEAN_DB_HOST || '122.51.117.18'
const PORT = Number(process.env.CLEAN_DB_PORT || 23303)
const NAME = process.env.CLEAN_DB_NAME || 'admin_project'
const USER = process.env.CLEAN_DB_USER || 'root'
const PASS = process.env.CLEAN_DB_PASS || 'mysql_azHdJz'

const APPLY = process.argv.includes('--apply')
/** 孤儿删除门槛（分钟）：防误删刚创建的进行中行 */
const ORPHAN_MIN_AGE_MIN = 10
/** 崩溃残留删除门槛（小时）：远超任何 cron 单轮时长 */
const CRASH_MIN_AGE_HOUR = 1

const ORPHAN_COND = `status = 'running'
  AND id NOT REGEXP '^[0-9a-f]{32}$'
  AND LEFT(id, 16) = LEFT(jobId, 16)
  AND startedAt < DATE_SUB(NOW(), INTERVAL ${ORPHAN_MIN_AGE_MIN} MINUTE)`
const CRASH_COND = `status = 'running'
  AND id REGEXP '^[0-9a-f]{32}$'
  AND startedAt < DATE_SUB(NOW(), INTERVAL ${CRASH_MIN_AGE_HOUR} HOUR)`

async function main(): Promise<void> {
  const { createRequire } = await import('node:module')
  const requireFromApp = createRequire(process.cwd() + '/package.json')
  const mysql = requireFromApp('mysql2/promise')
  const conn = await mysql.createConnection({
    host: HOST, port: PORT, user: USER, password: PASS, database: NAME, timezone: '+08:00', dateStrings: true
  })
  const q = async (sql: string, p?: unknown[]) => { const [r] = await conn.query(sql, p); return r as any[] }

  const before = await q(`SELECT
      SUM(id NOT REGEXP '^[0-9a-f]{32}$') AS orphans,
      SUM(id REGEXP '^[0-9a-f]{32}$') AS crashed,
      COUNT(*) AS totalRunning
    FROM cron_log WHERE status = 'running'`)
  console.log('清理前 running 行:', JSON.stringify(before[0]))

  const orphanStat = await q(`SELECT COUNT(*) n, MIN(startedAt) oldest, MAX(startedAt) newest
    FROM cron_log WHERE ${ORPHAN_COND}`)
  const crashStat = await q(`SELECT COUNT(*) n, MIN(startedAt) oldest, MAX(startedAt) newest
    FROM cron_log WHERE ${CRASH_COND}`)
  console.log(`A 孤儿（>${ORPHAN_MIN_AGE_MIN}min）:`, JSON.stringify(orphanStat[0]))
  console.log(`B 崩溃残留（>${CRASH_MIN_AGE_HOUR}h）:`, JSON.stringify(crashStat[0]))

  if (!APPLY) {
    console.log('\n[dry-run] 未加 --apply，不执行删除。加 --apply 执行。')
    await conn.end()
    return
  }

  const a = await q(`DELETE FROM cron_log WHERE ${ORPHAN_COND}`)
  const b = await q(`DELETE FROM cron_log WHERE ${CRASH_COND}`)
  console.log(`已删除：孤儿 ${a.affectedRows} 条、崩溃残留 ${b.affectedRows} 条`)

  const after = await q(`SELECT
      SUM(id NOT REGEXP '^[0-9a-f]{32}$') AS orphans,
      SUM(id REGEXP '^[0-9a-f]{32}$') AS crashed,
      COUNT(*) AS totalRunning
    FROM cron_log WHERE status = 'running'`)
  console.log('清理后 running 行:', JSON.stringify(after[0]))

  const dist = await q(`SELECT status, COUNT(*) n FROM cron_log GROUP BY status`)
  console.log('全表状态分布:', JSON.stringify(dist))
  await conn.end()
}

main().then(() => process.exit(0)).catch(e => { console.error('失败:', e.message); process.exit(1) })
