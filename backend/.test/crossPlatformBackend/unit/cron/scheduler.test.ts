/**
 * Scheduler 状态机单测（方案 §5 cron 行）
 *
 * 覆盖：toSchedulerJob 快照映射、resolveResumeAction 重启恢复决策表、
 * executeJob 状态机（任务不存在 skip / enabled=false 定时拦截但手动放行 /
 * running 防重入 / 未知类型抛错 / 成功与失败收尾落库参数 / preCheck 不过跳过 /
 * 执行体异常不炸调度）、startJob 的 nextRunAt 计算（interval/cron/once）。
 *
 * 测试手法（红线保障）：
 * - repo 用 stub 注入：替换 Scheduler 私有实例属性 jobRepo/logRepo（对象属性替换，实测可行）；
 * - 假 job 注入 jobImpls Map（空执行体，绝不触发任何真实任务）；
 * - CronLogRepository.prototype.create/update 原型级补丁兜底 CronLogger 模块级单例
 *   （logCron start 级会写库——补丁后断言而非真写，避免单测触碰 dev 库）；
 * - 不真实等待 setTimeout：只断言 timer 创建与 updateNextRunAt 参数，用后 stopAll 清理。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/cron/scheduler.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Scheduler, toSchedulerJob } from '../../../../apps/crossPlatformBackend/src/cron/scheduler'
import { resolveResumeAction } from '../../../../apps/crossPlatformBackend/src/cron/resumePlan'
import { getNextRun } from '../../../../apps/crossPlatformBackend/src/cron/cronParser'
import { BaseJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs'
import CronLogRepository from '../../../../apps/crossPlatformBackend/src/repository/CronLogRepository'
import CronJobRepository from '../../../../apps/crossPlatformBackend/src/repository/CronJobRepository'
import type { JobContext, JobResult, ConfigSchema } from '../../../../apps/crossPlatformBackend/src/cron/types'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import log4js from 'log4js'

// ---------- 原型级兜底补丁：CronLogger 的模块级 logRepo 不可替换，只能补类原型 ----------
const origLogCreate = CronLogRepository.prototype.create
const origLogUpdate = CronLogRepository.prototype.update
const origJobUpdateNextRunAt = CronJobRepository.prototype.updateNextRunAt
const origJobUpdateStatus = CronJobRepository.prototype.updateStatus
const origJobUpdateRunResult = CronJobRepository.prototype.updateRunResult
const origJobIncrementStats = CronJobRepository.prototype.incrementStats

before(() => {
  patchNetworkGuard()
  // 兜底：任何未被实例 stub 拦截的写库路径一律记录为 no-op，绝不真写 dev 库
  ;(CronLogRepository.prototype as any).create = async () => ({})
  ;(CronLogRepository.prototype as any).update = async () => [1]
  ;(CronJobRepository.prototype as any).updateNextRunAt = async () => [1]
  ;(CronJobRepository.prototype as any).updateStatus = async () => [1]
  ;(CronJobRepository.prototype as any).updateRunResult = async () => [1]
  ;(CronJobRepository.prototype as any).incrementStats = async () => undefined
})

after(async () => {
  CronLogRepository.prototype.create = origLogCreate
  CronLogRepository.prototype.update = origLogUpdate
  CronJobRepository.prototype.updateNextRunAt = origJobUpdateNextRunAt
  CronJobRepository.prototype.updateStatus = origJobUpdateStatus
  CronJobRepository.prototype.updateRunResult = origJobUpdateRunResult
  CronJobRepository.prototype.incrementStats = origJobIncrementStats
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

// ---------- 测试基建 ----------

/** 可编程假 job（空执行体）：execute 结果/异常/preCheck 可注入 */
class FakeJob extends BaseJob {
  name = '假任务'
  type = 'fakeType'
  description = '仅用于调度器状态机验证'
  executeCalls = 0
  preCheckCalls = 0
  result: JobResult = { success: true, message: 'ok', data: { n: 1 } }
  throwErr: Error | null = null
  preCheckResult = true

  async execute(_config: any, _context: JobContext): Promise<JobResult> {
    this.executeCalls++
    if (this.throwErr) throw this.throwErr
    return this.result
  }

  async preCheck(_config: any): Promise<boolean> {
    this.preCheckCalls++
    return this.preCheckResult
  }

  getConfigSchema(): ConfigSchema {
    return { fields: [] }
  }
}

/** 构造 scheduler：私有 repo 换成记录型 stub，jobImpls 注入假 job */
function makeScheduler(fake?: FakeJob) {
  const s = new Scheduler()
  const calls = {
    findById: [] as any[],
    updateStatus: [] as any[],
    updateRunResult: [] as any[],
    incrementStats: [] as any[],
    updateNextRunAt: [] as any[],
    logCreate: [] as any[],
    logUpdate: [] as any[]
  }
  ;(s as any).jobRepo = {
    findById: async (id: string) => {
      calls.findById.push(id)
      return null
    },
    updateStatus: async (...a: any[]) => {
      calls.updateStatus.push(a)
    },
    updateRunResult: async (...a: any[]) => {
      calls.updateRunResult.push(a)
    },
    incrementStats: async (...a: any[]) => {
      calls.incrementStats.push(a)
    },
    updateNextRunAt: async (...a: any[]) => {
      calls.updateNextRunAt.push(a)
    }
  }
  ;(s as any).logRepo = {
    create: async (row: any) => {
      calls.logCreate.push(row)
    },
    update: async (...a: any[]) => {
      calls.logUpdate.push(a)
    }
  }
  if (fake) {
    ;(s as any).jobImpls.set(fake.type, fake)
  }
  return { s, calls }
}

/** DB 行 → SchedulerJob 快照的测试行工厂 */
function rowOf(overrides: Record<string, unknown> = {}): Record<string, any> {
  return {
    id: 'job-1',
    name: '测试任务行',
    type: 'fakeType',
    schedule: null,
    scheduleType: 'interval',
    intervalValue: 30,
    intervalUnit: 'minute',
    randomDelayMin: 0,
    randomDelayMax: 0,
    config: { k: 'v' },
    enabled: true,
    status: 'idle',
    ...overrides
  }
}

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

// ---------- ① 纯映射与决策表 ----------

test('① toSchedulerJob：字段映射与兜底默认值（randomDelay=0 / config={} / enabled 布尔化）', () => {
  const snap = toSchedulerJob(rowOf())
  assert.deepEqual(snap, {
    id: 'job-1', name: '测试任务行', type: 'fakeType', schedule: null,
    scheduleType: 'interval', intervalValue: 30, intervalUnit: 'minute',
    randomDelayMin: 0, randomDelayMax: 0, config: { k: 'v' }, enabled: true
  })

  // 兜底：randomDelayMin 非法值归 0；config 缺省归 {}；enabled truthy/falsy 布尔化
  const degraded = toSchedulerJob({ id: 'x', name: 'n', type: 't', scheduleType: 'once' })
  assert.equal(degraded.randomDelayMin, 0)
  assert.equal(degraded.randomDelayMax, 0)
  assert.deepEqual(degraded.config, {})
  assert.equal(degraded.enabled, false)
  assert.equal(toSchedulerJob({ enabled: 1 }).enabled, true)
})

test('② resolveResumeAction 决策表：空/非法 → recalculate；未来 → timer；过期/当下 → catch-up', () => {
  const now = Date.now()
  assert.equal(resolveResumeAction(null, now), 'recalculate')
  assert.equal(resolveResumeAction(undefined, now), 'recalculate')
  assert.equal(resolveResumeAction('not-a-date', now), 'recalculate')
  assert.equal(resolveResumeAction(new Date(now + 60_000), now), 'timer')
  assert.equal(resolveResumeAction(new Date(now - 60_000), now), 'catch-up')
  assert.equal(resolveResumeAction(new Date(now), now), 'catch-up', '当下时刻按过期处理（立即补跑）')
})

// ---------- ② executeJob 状态机 ----------

test('③ executeJob：任务不存在 → skip 返回空 logId，不创建执行日志', async () => {
  const { s, calls } = makeScheduler()
  const out = await s.executeJob(toSchedulerJob(rowOf()), 'scheduled')
  assert.equal(out.logId, '')
  assert.equal(calls.logCreate.length, 0, '任务不存在不应创建 running 日志')
  s.stopAll()
})

test('④ executeJob：enabled=false + scheduled → 拦截；manual → 放行执行', async () => {
  const fake = new FakeJob()
  // —— scheduled：停用任务拦截
  const s1 = makeScheduler(fake)
  ;(s1.s as any).jobRepo.findById = async () => rowOf({ enabled: false })
  const out1 = await s1.s.executeJob(toSchedulerJob(rowOf({ enabled: false })), 'scheduled')
  assert.equal(out1.logId, '')
  assert.equal(fake.executeCalls, 0)
  assert.equal(s1.calls.logCreate.length, 0)
  s1.s.stopAll()

  // —— manual：手动触发不受 enabled 门控（管理端「立即执行」语义）
  const s2 = makeScheduler(fake)
  ;(s2.s as any).jobRepo.findById = async () => rowOf({ enabled: false })
  const out2 = await s2.s.executeJob(toSchedulerJob(rowOf({ enabled: false })), 'manual')
  assert.notEqual(out2.logId, '')
  assert.equal(fake.executeCalls, 1)
  assert.equal(s2.calls.logCreate.length, 1)
  s2.s.stopAll()
})

test('⑤ executeJob：running 防重入 → 跳过本次触发，不重复建日志', async () => {
  const fake = new FakeJob()
  const { s, calls } = makeScheduler(fake)
  ;(s as any).jobRepo.findById = async () => rowOf({ status: 'running' })
  const out = await s.executeJob(toSchedulerJob(rowOf({ status: 'running' })), 'scheduled')
  assert.equal(out.logId, '')
  assert.equal(fake.executeCalls, 0)
  assert.equal(calls.logCreate.length, 0)
  s.stopAll()
})

test('⑥ executeJob：未知任务类型 → 抛错（在建日志之前，库零写入）', async () => {
  const { s, calls } = makeScheduler()
  ;(s as any).jobRepo.findById = async () => rowOf({ type: 'noSuchType' })
  await assert.rejects(
    s.executeJob(toSchedulerJob(rowOf({ type: 'noSuchType' })), 'scheduled'),
    /未知的任务类型/
  )
  assert.equal(calls.logCreate.length, 0, '未知类型在校验阶段抛出，不应有日志写入')
  s.stopAll()
})

test('⑦ executeJob 成功收尾：建 running 日志 → 置 running → 成功态落库参数逐项断言', async () => {
  const fake = new FakeJob()
  const { s, calls } = makeScheduler(fake)
  ;(s as any).jobRepo.findById = async () => rowOf()

  const { logId } = await s.executeJob(toSchedulerJob(rowOf()), 'scheduled')

  // logId 为 32 位 hex（uuid 去连字符）
  assert.match(logId, /^[0-9a-f]{32}$/)
  // 日志创建参数
  assert.equal(calls.logCreate.length, 1)
  const created = calls.logCreate[0]
  assert.equal(created.id, logId)
  assert.equal(created.jobId, 'job-1')
  assert.equal(created.jobType, 'fakeType')
  assert.equal(created.triggerType, 'scheduled')
  assert.equal(created.status, 'running')
  assert.ok(created.startedAt instanceof Date)
  // 任务状态：先 running
  assert.deepEqual(calls.updateStatus[0], ['job-1', 'running'])
  // 收尾：日志成功态 + 任务 idle + 统计自增
  const [updId, updData] = calls.logUpdate[0]
  assert.equal(updId, logId)
  assert.equal(updData.status, 'success')
  assert.equal(updData.message, 'ok')
  assert.deepEqual(updData.result, { n: 1 })
  assert.ok(updData.finishedAt instanceof Date)
  assert.equal(typeof updData.duration, 'number')
  const [runId, runData] = calls.updateRunResult[0]
  assert.equal(runId, 'job-1')
  assert.equal(runData.status, 'idle', '成功后任务回 idle')
  assert.equal(runData.lastRunStatus, 'success')
  assert.equal(runData.lastRunMessage, 'ok', '成功态 lastRunMessage 记录 result.message')
  assert.deepEqual(calls.incrementStats[0], ['job-1', { run: true, success: true, fail: false }])
  s.stopAll()
})

test('⑧ executeJob 执行体抛异常：调度不炸（resolve）、失败态逐项落库', async () => {
  const fake = new FakeJob()
  fake.throwErr = new Error('任务体故意抛错')
  const { s, calls } = makeScheduler(fake)
  ;(s as any).jobRepo.findById = async () => rowOf()

  // 关键契约：executeJob 不向外抛（异常在 runJobBody 内消化，调度循环不受影响）
  const { logId } = await s.executeJob(toSchedulerJob(rowOf()), 'scheduled')
  assert.match(logId, /^[0-9a-f]{32}$/)

  assert.equal(fake.executeCalls, 1)
  const [updId, updData] = calls.logUpdate[0]
  assert.equal(updId, logId)
  assert.equal(updData.status, 'failed')
  assert.equal(updData.errorMessage, '任务体故意抛错')
  const [runId, runData] = calls.updateRunResult[0]
  assert.equal(runId, 'job-1')
  assert.equal(runData.status, 'error', '失败后任务置 error')
  assert.equal(runData.lastRunStatus, 'failed')
  assert.equal(runData.lastRunMessage, '任务体故意抛错')
  assert.deepEqual(calls.incrementStats[0], ['job-1', { run: true, success: false, fail: true }])
  s.stopAll()
})

test('⑨ executeJob 返回 success:false：按 failed 收尾，errorMessage 优先取 data.errorMessage', async () => {
  const fake = new FakeJob()
  fake.result = { success: false, message: '业务失败', data: { errorMessage: '细节原因' } }
  const { s, calls } = makeScheduler(fake)
  ;(s as any).jobRepo.findById = async () => rowOf()

  await s.executeJob(toSchedulerJob(rowOf()), 'manual')

  const [, updData] = calls.logUpdate[0]
  assert.equal(updData.status, 'failed')
  assert.equal(updData.message, '业务失败')
  assert.equal(updData.errorMessage, '细节原因')
  const [, runData] = calls.updateRunResult[0]
  assert.equal(runData.status, 'error')
  assert.equal(runData.lastRunMessage, '细节原因')
  assert.deepEqual(calls.incrementStats[0], ['job-1', { run: true, success: false, fail: true }])
  s.stopAll()
})

test('⑩ executeJob preCheck 不过：视为成功跳过，execute 不执行', async () => {
  const fake = new FakeJob()
  fake.preCheckResult = false
  const { s, calls } = makeScheduler(fake)
  ;(s as any).jobRepo.findById = async () => rowOf()

  const { logId } = await s.executeJob(toSchedulerJob(rowOf()), 'scheduled')
  assert.notEqual(logId, '')
  assert.equal(fake.preCheckCalls, 1)
  assert.equal(fake.executeCalls, 0, '前置检查未通过时执行体绝不触发（红线）')

  const [, updData] = calls.logUpdate[0]
  assert.equal(updData.status, 'success', 'preCheck 不过按成功跳过收尾')
  const [, runData] = calls.updateRunResult[0]
  assert.equal(runData.status, 'idle')
  assert.equal(runData.lastRunStatus, 'success')
  s.stopAll()
})

// ---------- ③ nextRunAt 计算（startJob → setTimer → updateNextRunAt 参数断言） ----------

test('⑪ startJob interval 型：nextRunAt = now + interval（30 分钟档，含误差容忍）', async () => {
  const { s, calls } = makeScheduler()
  const before = Date.now()
  await s.startJob(toSchedulerJob(rowOf({ type: 'dataClean', scheduleType: 'interval', intervalValue: 30, intervalUnit: 'minute' })))
  await flush()

  assert.equal(calls.updateNextRunAt.length, 1)
  const [jobId, nextRun] = calls.updateNextRunAt[0]
  assert.equal(jobId, 'job-1')
  const expectedMin = before + 30 * 60 * 1000
  const expectedMax = Date.now() + 30 * 60 * 1000
  assert.ok((nextRun as Date).getTime() >= expectedMin - 2000, 'nextRunAt 不应早于 now+30min')
  assert.ok((nextRun as Date).getTime() <= expectedMax + 2000, 'nextRunAt 不应明显晚于 now+30min')
  s.stopAll()
})

test('⑫ startJob interval 型单位换算：day=24h；intervalValue 非法回落 1 分钟', async () => {
  const { s, calls } = makeScheduler()
  await s.startJob(toSchedulerJob(rowOf({ type: 'dataClean', scheduleType: 'interval', intervalValue: 2, intervalUnit: 'day' })))
  await flush()
  const [, dayNext] = calls.updateNextRunAt[0]
  assert.ok(Math.abs((dayNext as Date).getTime() - (Date.now() + 2 * 24 * 60 * 60 * 1000)) < 5000)

  calls.updateNextRunAt.length = 0
  await s.startJob(toSchedulerJob(rowOf({ id: 'job-2', type: 'dataClean', scheduleType: 'interval', intervalValue: 0, intervalUnit: 'minute' })))
  await flush()
  const [, fallbackNext] = calls.updateNextRunAt[0]
  assert.ok(Math.abs((fallbackNext as Date).getTime() - (Date.now() + 60 * 1000)) < 5000, 'intervalValue=0 应回落 1 分钟')
  s.stopAll()
})

test('⑬ startJob cron 型：nextRunAt 命中北京时间 9/21 点整（邮件日报 0 9,21 * * *）', async () => {
  const { s, calls } = makeScheduler()
  await s.startJob(toSchedulerJob(rowOf({ type: 'mailReport', scheduleType: 'cron', schedule: '0 9,21 * * *' })))
  await flush()

  assert.equal(calls.updateNextRunAt.length, 1)
  const [, nextRun] = calls.updateNextRunAt[0] as [string, Date]
  assert.ok(nextRun.getTime() > Date.now(), 'cron nextRunAt 必在未来')

  // 与 cronParser 同口径取上海墙钟字段（en-US 会把 0 点格式化成 24，需 %24）
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', hour12: false, hour: '2-digit', minute: '2-digit'
  }).formatToParts(nextRun)
  const hour = Number(parts.find(p => p.type === 'hour')!.value) % 24
  const minute = Number(parts.find(p => p.type === 'minute')!.value)
  assert.ok([9, 21].includes(hour), `下次执行应为北京 9 或 21 点，实际 ${hour} 点`)
  assert.equal(minute, 0, '分钟应为整点 0 分')
  s.stopAll()
})

test('⑭ startJob once 型未来时刻：nextRunAt 精确等于目标时刻', async () => {
  const { s, calls } = makeScheduler()
  const target = new Date(Date.now() + 10 * 60 * 1000)
  await s.startJob(toSchedulerJob(rowOf({ id: 'job-3', type: 'dataClean', scheduleType: 'once', schedule: target.toISOString() })))
  await flush()

  assert.equal(calls.updateNextRunAt.length, 1)
  const [, nextRun] = calls.updateNextRunAt[0]
  assert.equal((nextRun as Date).getTime(), target.getTime(), 'once 型应精确沿用目标时刻')
  s.stopAll()
})

test('⑮ cronParser.getNextRun 基础语义：非法表达式返回 null，合法表达式返回未来整档时刻', () => {
  assert.equal(getNextRun('bad expression'), null, '字段数非 5 → null')
  assert.equal(getNextRun('61 * * * *'), null, '分钟越界 → null')
  assert.equal(getNextRun('0 0 32 * *'), null, '日字段越界 → null')

  // 每 15 分钟：从 10:07 起下一个整档是 10:15
  const from = new Date('2026-11-06T10:07:00+08:00')
  const next = getNextRun('*/15 * * * *', from)
  assert.ok(next, '每 15 分钟表达式应有解')
  assert.equal(next!.getMinutes() % 15, 0, '应落在 0/15/30/45 整档')
  assert.ok(next!.getTime() > from.getTime())
  assert.ok(next!.getTime() - from.getTime() <= 15 * 60 * 1000, '最多等一个完整档位')
})
