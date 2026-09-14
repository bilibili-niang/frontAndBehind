/**
 * 探针:验证 BaseJob.getLiveProgress 通用兜底。
 * 临时插入一条 status='running' 的 cron_log(startedAt=8 分钟前)→ 断言文案 → 删除测试行。
 * 运行:cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/pancrawl-ingest-status/probe-fallback.mts
 */
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const requireApp = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
requireApp('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const appUrl = (rel: string) => pathToFileURL(`R:/frontAndBehind/backend/apps/crossPlatformBackend/src/${rel}`).href

const { default: db } = await import(appUrl('config/db.ts'))
const { BaseJob } = await import(appUrl('cron/jobs/base.job.ts'))

const JOB_ID = 'fdeb39d18d294af1977ba880b10e9ddc' // shareHealth(只读统计任务,无并发执行冲突)
const TEST_ID = 'selftest000000000000000000000001'
const exec = (sql: string) => (db as any).query(sql)

// 清理可能残留
await exec(`DELETE FROM cron_log WHERE id = '${TEST_ID}'`)

// 1. 无 running 日志 → null
const before = await BaseJob.prototype.getLiveProgress.call({}, JOB_ID)
console.log('[probe] before =', before)

// 2. 插入 running 日志(startedAt = 8 分钟前)
await exec(
  `INSERT INTO cron_log (id, jobId, jobName, jobType, triggerType, status, message, startedAt, createdAt)
   VALUES ('${TEST_ID}', '${JOB_ID}', '进度兜底自测', 'shareHealth', 'manual', 'running', '开始执行',
           NOW() - INTERVAL 8 MINUTE, NOW())`
)
const during = await BaseJob.prototype.getLiveProgress.call({}, JOB_ID)
console.log('[probe] during =', during)
if (!during || !/执行中 · 已运行 \d+ 分钟/.test(during)) {
  console.error('[probe] FAIL: 兜底文案不符合预期:', during)
  process.exit(1)
}

// 3. 清理测试行
await exec(`DELETE FROM cron_log WHERE id = '${TEST_ID}'`)
const after = await BaseJob.prototype.getLiveProgress.call({}, JOB_ID)
console.log('[probe] after cleanup =', after)
console.log('[probe] FALLBACK_OK')
process.exit(0)
