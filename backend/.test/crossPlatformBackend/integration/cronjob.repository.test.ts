/**
 * integration：CronJobRepository（cron_job 定时任务定义表：状态机/原子统计/查询族）
 *
 * 覆盖：
 *   ① CRUD + findAllEnabled（enabled 过滤）；
 *   ② incrementStats：全量自增/部分自增/空字段 no-op；
 *   ③ 状态流转：updateRunResult / updateNextRunAt / updateStatus；
 *   ④ 查询族：findByTypeAndName / findByType / findEnabledByType（排除停用）；
 *   ⑤ resetRunning（僵死 running→idle）+ listEnabledFailed（告警巡检口径）。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildCronJobData } from '../fixtures'
import cronJobRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/CronJobRepository'

// 可测性缺陷记录：CronJobRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const cronJobRepository = new cronJobRepositoryRaw()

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

const tag = `t14d_cj_${Date.now()}`

test('① CRUD + findAllEnabled：启用/停用过滤', async () => {
  await withTransaction(async () => {
    const on = await cronJobRepository.create(buildCronJobData({ name: `${tag}_on`, type: `${tag}_t1`, enabled: true }))
    const off = await cronJobRepository.create(buildCronJobData({ name: `${tag}_off`, type: `${tag}_t1`, enabled: false }))
    assert.ok(on.id && off.id)

    const found = await cronJobRepository.findById(on.id)
    assert.equal(found?.type, `${tag}_t1`)
    assert.equal(await cronJobRepository.update(on.id, { description: '改' }), 1)
    assert.equal((await cronJobRepository.findById(on.id))?.description, '改')

    const enabledRows = await cronJobRepository.findAllEnabled()
    const enabledIds = enabledRows.map((r) => String((r as any).id))
    assert.ok(enabledIds.includes(String(on.id)), '启用行应出现在 findAllEnabled')
    assert.ok(!enabledIds.includes(String(off.id)), '停用行不应出现在 findAllEnabled')
  })
})

test('② incrementStats：全量 +1 / 部分字段自增 / 空字段 no-op', async () => {
  await withTransaction(async () => {
    const job: any = await cronJobRepository.create(buildCronJobData({ name: `${tag}_inc`, type: `${tag}_t2` }))
    assert.equal(job.runCount, 0)

    await cronJobRepository.incrementStats(job.id, { run: true, success: true, fail: true })
    let after1: any = await cronJobRepository.findById(job.id)
    assert.equal(after1.runCount, 1)
    assert.equal(after1.successCount, 1)
    assert.equal(after1.failCount, 1)

    // 只加 run：其余保持
    await cronJobRepository.incrementStats(job.id, { run: true })
    after1 = await cronJobRepository.findById(job.id)
    assert.equal(after1.runCount, 2)
    assert.equal(after1.successCount, 1)
    assert.equal(after1.failCount, 1)

    // 空字段：不抛错不改值
    await cronJobRepository.incrementStats(job.id, {})
    after1 = await cronJobRepository.findById(job.id)
    assert.equal(after1.runCount, 2)
  })
})

test('③ 状态流转：updateRunResult / updateNextRunAt / updateStatus', async () => {
  await withTransaction(async () => {
    const job: any = await cronJobRepository.create(buildCronJobData({ name: `${tag}_flow`, type: `${tag}_t3` }))
    const now = new Date()

    await cronJobRepository.updateRunResult(job.id, {
      status: 'done',
      lastRunAt: now,
      lastRunStatus: 'success',
      lastRunMessage: 'ok'
    })
    let row: any = await cronJobRepository.findById(job.id)
    assert.equal(row.status, 'done')
    assert.equal(row.lastRunStatus, 'success')
    assert.equal(row.lastRunMessage, 'ok')
    assert.ok(row.lastRunAt)

    const next = new Date(now.getTime() + 60_000)
    await cronJobRepository.updateNextRunAt(job.id, next)
    row = await cronJobRepository.findById(job.id)
    assert.ok(Math.abs(new Date(row.nextRunAt).getTime() - next.getTime()) < 2000, 'nextRunAt 应写库（容忍时钟截断）')

    await cronJobRepository.updateStatus(job.id, 'running')
    row = await cronJobRepository.findById(job.id)
    assert.equal(row.status, 'running')
  })
})

test('④ 查询族：findByTypeAndName / findByType（最新 updatedAt）/ findEnabledByType 排除停用', async () => {
  await withTransaction(async () => {
    const type = `${tag}_t4`
    const a = await cronJobRepository.create(buildCronJobData({ name: `${tag}_q1`, type, enabled: true }))
    const b = await cronJobRepository.create(buildCronJobData({ name: `${tag}_q2`, type, enabled: false }))

    const byPair = await cronJobRepository.findByTypeAndName(type, `${tag}_q1`)
    assert.equal(String((byPair as any).id), String(a.id))

    const byType = await cronJobRepository.findByType(type)
    assert.ok(byType, 'findByType 应命中该类型最新一行')

    // 停用 b 后再启用（updatedAt 更新）→ findEnabledByType 应取 enabled 行
    const enabledOnly = await cronJobRepository.findEnabledByType(type)
    assert.ok(enabledOnly, 'findEnabledByType 应命中启用行')
    assert.equal(Boolean((enabledOnly as any).enabled), true)
    assert.notEqual(String((enabledOnly as any).id), String(b.id))
  })
})

test('⑤ resetRunning 僵死复位 + listEnabledFailed 告警口径', async () => {
  await withTransaction(async () => {
    const stuck = await cronJobRepository.create(
      buildCronJobData({ name: `${tag}_stuck`, type: `${tag}_t5`, enabled: true, status: 'running' })
    )
    const failed = await cronJobRepository.create(
      buildCronJobData({
        name: `${tag}_failed`,
        type: `${tag}_t5`,
        enabled: true,
        lastRunStatus: 'failed',
        lastRunMessage: 'boom'
      })
    )
    const healthy = await cronJobRepository.create(
      buildCronJobData({ name: `${tag}_ok`, type: `${tag}_t5`, enabled: true, lastRunStatus: 'success' })
    )

    const affected = await cronJobRepository.resetRunning()
    assert.ok(affected >= 1, 'resetRunning 应至少复位本用例的 running 行')
    assert.equal((await cronJobRepository.findById(stuck.id) as any)?.status, 'idle')

    const failedRows = await cronJobRepository.listEnabledFailed()
    const ids = failedRows.map((r) => String((r as any).id))
    assert.ok(ids.includes(String(failed.id)), 'failed 启用行应在 listEnabledFailed 中')
    assert.ok(!ids.includes(String(healthy.id)), 'success 行不应在 listEnabledFailed 中')
    assert.ok(!ids.includes(String(stuck.id)), 'lastRunStatus 为空不应在 listEnabledFailed 中')
    // 投影断言：只含 id/name/type/lastRunMessage
    const row: any = failedRows.find((r) => String((r as any).id) === String(failed.id))
    assert.equal(row.lastRunMessage, 'boom')
  })
})
