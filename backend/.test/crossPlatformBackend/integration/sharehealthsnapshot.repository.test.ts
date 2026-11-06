/**
 * integration：ShareHealthSnapshotRepository（share_health_snapshot R11 健康度日报）
 *
 * 覆盖：
 *   ① upsertByDate 新建 → paginateDesc 分页（statDate DESC）→ findLatest 最新一条；
 *   ② upsertByDate 同日重跑幂等：metrics 刷新且不产生第二行（唯一索引 statDate）；
 *   ③ findRecentDays 近 N 天窗口（旧→新排序）；
 *   ④ Base CRUD 路径。
 *
 * statDate 为 DATEONLY 唯一索引：用例统一取固定历史日期 + 事务回滚零残留，重复执行零冲突。
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildShareHealthSnapshotData } from '../fixtures'
import shareHealthSnapshotRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/ShareHealthSnapshotRepository'

// 可测性缺陷记录：ShareHealthSnapshotRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const shareHealthSnapshotRepository = new shareHealthSnapshotRepositoryRaw()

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

// 用例独立的历史日期（DATEONLY 唯一索引无法加前缀；回滚零残留下固定日期安全）
const D1 = '2026-05-01'
const D2 = '2026-05-02'
const D3 = '2026-05-03'

test('① upsert 新建 → paginateDesc 分页 → findLatest 最新一条', async () => {
  await withTransaction(async () => {
    const s1 = await shareHealthSnapshotRepository.upsertByDate(D1, { totalShares: 10, valid: 8 })
    const s2 = await shareHealthSnapshotRepository.upsertByDate(D2, { totalShares: 20, valid: 18 })
    const s3 = await shareHealthSnapshotRepository.upsertByDate(D3, { totalShares: 30, valid: 27 })
    assert.ok(s1.id && s2.id && s3.id)

    const page = await shareHealthSnapshotRepository.paginateDesc(1, 2)
    assert.ok(page.total >= 3, '分页 total 应不少于本用例 3 行')
    const dates = page.records.map((r: any) => String(r.statDate))
    assert.deepEqual(dates, [...dates].sort().reverse(), 'statDate 应倒序')

    const latest: any = await shareHealthSnapshotRepository.findLatest()
    assert.ok(latest, 'findLatest 应命中')
    assert.ok(!String(latest.statDate).localeCompare(D3) || String(latest.statDate) >= D3, '最新行应为最大日期')

    // metrics JSON 往返
    const row: any = await shareHealthSnapshotRepository.findById(s2.id)
    assert.deepEqual(row.metrics, { totalShares: 20, valid: 18 })
  })
})

test('② upsertByDate 同日重跑幂等：刷新 metrics 不产生第二行', async () => {
  await withTransaction(async () => {
    await shareHealthSnapshotRepository.upsertByDate(D1, { totalShares: 1 })
    await shareHealthSnapshotRepository.upsertByDate(D1, { totalShares: 99, refreshed: true })

    assert.equal(
      await shareHealthSnapshotRepository.count({ where: { statDate: D1 } }),
      1,
      '同日重跑只应有一行'
    )
    const row: any = (await shareHealthSnapshotRepository.findAll({ where: { statDate: D1 } }))[0]
    assert.deepEqual(row.metrics, { totalShares: 99, refreshed: true }, 'metrics 应被刷新')
  })
})

test('③ findRecentDays：近 N 天窗口 + 旧→新排序', async () => {
  await withTransaction(async () => {
    // 造一行 30 天前的"旧"快照：statDate 直写过期日期，findRecentDays(7) 不应包含
    await shareHealthSnapshotRepository.create(buildShareHealthSnapshotData({
      statDate: '2026-04-01',
      metrics: { stale: true }
    }))
    const recent = await shareHealthSnapshotRepository.upsertByDate(D2, { recent: true })

    const rows7 = await shareHealthSnapshotRepository.findRecentDays(7)
    const ids7 = rows7.map((r) => String(r.id))
    const staleRow: any = (await shareHealthSnapshotRepository.findAll({ where: { statDate: '2026-04-01' } }))[0]
    assert.ok(!ids7.includes(String(staleRow?.id)),
      '窗口外旧行不应在近 7 天结果中')

    // 窗口放宽到能覆盖 D2（窗口按 now-N 天，D2 为固定历史日期 → days 需覆盖到 5 月初）
    const rowsWide = await shareHealthSnapshotRepository.findRecentDays(400)
    const idsWide = rowsWide.map((r) => String(r.id))
    assert.ok(idsWide.includes(String(recent.id)), '宽窗口应包含 D2 行')
    const dates = rowsWide.map((r: any) => String(r.statDate))
    assert.deepEqual(dates, [...dates].sort(), 'findRecentDays 应按 statDate 升序')
  })
})

test('④ Base CRUD 路径', async () => {
  await withTransaction(async () => {
    const created = await shareHealthSnapshotRepository.create(
      buildShareHealthSnapshotData({ statDate: '2026-05-10', metrics: { crud: 1 } })
    )
    assert.ok(created.id)
    assert.equal((await shareHealthSnapshotRepository.findById(created.id) as any)?.statDate, '2026-05-10')
    assert.equal(await shareHealthSnapshotRepository.deleteById(created.id), 1)
    assert.equal(await shareHealthSnapshotRepository.findById(created.id), null)
  })
})
