/**
 * integration：CronLogRepository（cron_log 执行日志表：统计聚合/过期清理/连败判定）
 *
 * 覆盖：
 *   ① getStats 聚合契约：totalRuns/successRuns/failRuns/avgDuration + JSON result 求和
 *      （panLinkCount/extractedCount/importedCount/duplicateCount）+ dailyRows 按天分组；
 *   ② getStats 日期窗口过滤（startDate/endDate）；
 *   ③ listRecentScheduledStatuses：triggerType=scheduled 过滤 + startedAt 倒序 + limit；
 *   ④ deleteBefore：只删 createdAt 早于阈值行。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildCronLogData } from '../fixtures'
import cronLogRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/CronLogRepository'

// 可测性缺陷记录：CronLogRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const cronLogRepository = new cronLogRepositoryRaw()

let seq: Awaited<ReturnType<typeof getSeq>>

before(async () => {
  seq = await getSeq()
})

after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

test('① getStats 聚合：状态计数 + JSON 求和 + 平均时长 + dailyRows', async () => {
  const jobId = `t14d_cl_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  const today = new Date()
  const ok = (n: number) =>
    buildCronLogData({
      jobId,
      jobName: 'stats-job',
      jobType: 'panCrawl',
      triggerType: 'scheduled',
      status: 'success',
      duration: 100 + n * 50,
      result: { panLinkCount: 3, extractedCount: 2, importedCount: 1, duplicateCount: 1 },
      startedAt: new Date(today.getTime() - n * 1000),
      finishedAt: today
    })

  await withTransaction(async () => {
    await cronLogRepository.create(ok(1))
    await cronLogRepository.create(ok(2))
    await cronLogRepository.create(
      buildCronLogData({
        jobId,
        status: 'failed',
        errorMessage: '网络超时',
        triggerType: 'scheduled',
        duration: null,
        result: { panLinkCount: 1 },
        startedAt: today
      })
    )

    const stats = await cronLogRepository.getStats(jobId)
    assert.equal(stats.totalRuns, 3)
    assert.equal(stats.successRuns, 2)
    assert.equal(stats.failRuns, 1)
    assert.equal(stats.avgDuration, 175, '成功行均值 (150+200)/2=175')

    // JSON result 求和（buildJsonSumAttrs 口径）：links 单键 3+3+1=7；
    // extracted 唯一带 panLinkCount 回退：2+2+COALESCE(NULL→1)=5；
    // imported/duplicate 为单键 COALESCE(key,0) 无回退：1+1+0=2 / 1+1+0=2
    assert.equal(stats.totalLinks, 7)
    assert.equal(stats.totalExtracted, 5)
    assert.equal(stats.totalImported, 2)
    assert.equal(stats.totalDuplicate, 2)

    // dailyRows：同日 3 行一组，聚合口径与总量一致
    assert.equal(stats.dailyRows.length, 1)
    assert.equal(stats.dailyRows[0].runs, 3)
    assert.equal(stats.dailyRows[0].success, 2)
    assert.equal(stats.dailyRows[0].fail, 1)
    assert.equal(stats.dailyRows[0].links, 7)
    assert.equal(stats.dailyRows[0].extracted, 5, 'dailyRows 与总量同口径（含回退）')
    assert.equal(stats.dailyRows[0].imported, 2)
    assert.equal(stats.dailyRows[0].duplicate, 2)
    assert.ok(stats.dailyRows[0].date, 'dailyRows 应带 YYYY-MM-DD 日期串')
  })
})

test('② getStats 日期窗口：窗口内命中、窗口外过滤', async () => {
  const jobId = `t14d_cl_w_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  const now = new Date()
  const yesterday = new Date(now.getTime() - 86400_000)

  await withTransaction(async () => {
    // 旧行：显式 createdAt 打到昨天（getStats 的窗口走 createdAt）
    await cronLogRepository.create(
      buildCronLogData({ jobId, status: 'success', createdAt: yesterday, result: { panLinkCount: 9 } })
    )
    await cronLogRepository.create(buildCronLogData({ jobId, status: 'success', result: { panLinkCount: 1 } }))

    const iso = (d: Date) => d.toISOString().slice(0, 10)
    const todayOnly = await cronLogRepository.getStats(jobId, iso(now), iso(now))
    assert.equal(todayOnly.totalRuns, 1, 'endDate 截到 23:59:59，今天窗口应只含新行')
    assert.equal(todayOnly.totalLinks, 1)

    const all = await cronLogRepository.getStats(jobId, iso(yesterday), iso(now))
    assert.equal(all.totalRuns, 2)
  })
})

test('③ listRecentScheduledStatuses：scheduled 过滤 + startedAt 倒序 + limit', async () => {
  const jobId = `t14d_cl_r_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  const base = Date.now()

  await withTransaction(async () => {
    await cronLogRepository.create(
      buildCronLogData({ jobId, triggerType: 'scheduled', status: 'success', startedAt: new Date(base) })
    )
    await cronLogRepository.create(
      buildCronLogData({ jobId, triggerType: 'scheduled', status: 'failed', startedAt: new Date(base + 10_000) })
    )
    await cronLogRepository.create(
      buildCronLogData({ jobId, triggerType: 'manual', status: 'success', startedAt: new Date(base + 20_000) })
    )

    const statuses = await cronLogRepository.listRecentScheduledStatuses(jobId, 20)
    assert.deepEqual(statuses, ['failed', 'success'], 'scheduled 过滤 + startedAt 倒序')

    const limited = await cronLogRepository.listRecentScheduledStatuses(jobId, 1)
    assert.deepEqual(limited, ['failed'], 'limit 截断取最新一条')
  })
})

test('④ deleteBefore：只删阈值前旧行，新行保留', async () => {
  const jobId = `t14d_cl_d_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  const now = new Date()
  const old = new Date(now.getTime() - 7 * 86400_000)

  await withTransaction(async () => {
    await cronLogRepository.create(buildCronLogData({ jobId, status: 'success', createdAt: old }))
    await cronLogRepository.create(buildCronLogData({ jobId, status: 'success', createdAt: now }))

    const deleted = await cronLogRepository.deleteBefore(new Date(now.getTime() - 86400_000))
    assert.equal(deleted, 1, '应只删昨天旧行')
    assert.equal(await cronLogRepository.count({ where: { jobId } }), 1, '新行应保留')
  })
})
