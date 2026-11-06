/**
 * integration：ShareReportRepository（share_report 投诉表：提交/去重时间/限流计数/状态流转）
 *
 * 覆盖：
 *   ① createReport → findLatestAt（最新投诉时间；无记录返回 null）；
 *   ② countSince 时间窗计数（delta 断言，兼容表内已有数据）；
 *   ③ findAdminRows 状态筛选 / all + createdAt 倒序；
 *   ④ updateStatus 单条流转（同态跳过 status<>target 语义）；
 *   ⑤ updateStatusBatch 批量处理（同态/不存在自然跳过）；
 *   ⑥ countByStatus 分组计数。
 *
 * reportShareId 无 FK 约束（CHAR(32) 快照语义），资源删除后记录保留。
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildShareReportData } from '../fixtures'
import shareReportRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/ShareReportRepository'

// 可测性缺陷记录：ShareReportRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const shareReportRepository = new shareReportRepositoryRaw()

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

const REPORT_STATUS = { PENDING: 0, HANDLED: 1, IGNORED: 2 }

test('① createReport → findLatestAt 去重时间锚点', async () => {
  await withTransaction(async () => {
    const shareId = `t14d_${Date.now()}`.slice(0, 32)
    assert.equal(await shareReportRepository.findLatestAt(shareId, 'infringement'), null, '无记录应返回 null')

    const first = await shareReportRepository.createReport({
      reportShareId: shareId,
      reportType: 'infringement',
      reason: '第一次投诉',
      contact: null
    })
    assert.ok(first.id)
    assert.equal(first.status, REPORT_STATUS.PENDING, '默认待处理')

    const latest = await shareReportRepository.findLatestAt(shareId, 'infringement')
    assert.ok(latest, '有记录应返回时间')
    assert.ok(new Date(latest).getTime() > Date.now() - 60_000, '时间应为刚才')

    // 不同 reportType 隔离
    assert.equal(await shareReportRepository.findLatestAt(shareId, 'other'), null)
  })
})

test('② countSince 时间窗 delta：窗内计数', async () => {
  await withTransaction(async () => {
    const before = await shareReportRepository.countSince(new Date(Date.now() - 3600_000))
    await shareReportRepository.createReport({
      reportShareId: `t14d_${Date.now()}`.slice(0, 32),
      reportType: 'infringement',
      reason: '限流计数行 1',
      contact: null
    })
    await shareReportRepository.createReport({
      reportShareId: `t14d_${Date.now()}`.slice(0, 32),
      reportType: 'infringement',
      reason: '限流计数行 2',
      contact: null
    })
    const after = await shareReportRepository.countSince(new Date(Date.now() - 3600_000))
    assert.equal(after - before, 2, '一小时内计数应 +2')

    // 远古窗口起点 → 覆盖全部（≥ after）
    assert.ok((await shareReportRepository.countSince(new Date(0))) >= after)
  })
})

test('③ findAdminRows 状态筛选 + all 全量 + createdAt 倒序', async () => {
  await withTransaction(async () => {
    const shareId = `t14d_${Date.now()}`.slice(0, 32)
    const r1 = await shareReportRepository.createReport({
      reportShareId: shareId, reportType: 'infringement', reason: '行1', contact: null
    })
    // 跨秒创建：DATETIME 秒级精度下同秒并列无次级排序键，跨秒才能稳定验证 DESC
    await new Promise((resolve) => setTimeout(resolve, 1100))
    const r2 = await shareReportRepository.createReport({
      reportShareId: shareId, reportType: 'infringement', reason: '行2', contact: null
    })
    await shareReportRepository.updateStatus(String(r2.id), REPORT_STATUS.HANDLED, '核实已处理')

    const pendingRows = await shareReportRepository.findAdminRows(REPORT_STATUS.PENDING)
    const pendingIds = pendingRows.map((r) => String(r.id))
    assert.ok(pendingIds.includes(String(r1.id)), 'PENDING 筛选应含待处理行')
    assert.ok(!pendingIds.includes(String(r2.id)), 'PENDING 筛选不应含已处理行')

    const allRows = await shareReportRepository.findAdminRows('all')
    const allIds = allRows.map((r) => String(r.id))
    assert.ok(allIds.includes(String(r1.id)) && allIds.includes(String(r2.id)), 'all 应含两行')
    // 倒序：r2 创建晚于 r1 → allRows 中 r2 在前
    assert.ok(allIds.indexOf(String(r2.id)) < allIds.indexOf(String(r1.id)), 'createdAt DESC 排序')
  })
})

test('④ updateStatus 同态跳过语义 + handleNote 落库', async () => {
  await withTransaction(async () => {
    const row = await shareReportRepository.createReport({
      reportShareId: `t14d_${Date.now()}`.slice(0, 32),
      reportType: 'infringement', reason: '单条流转', contact: null
    })

    assert.equal(
      await shareReportRepository.updateStatus(String(row.id), REPORT_STATUS.HANDLED, '已核实'),
      1, 'PENDING→HANDLED 应生效'
    )
    const after = await shareReportRepository.findById(String(row.id))
    assert.equal(after?.status, REPORT_STATUS.HANDLED)
    assert.equal(after?.handleNote, '已核实')

    assert.equal(
      await shareReportRepository.updateStatus(String(row.id), REPORT_STATUS.HANDLED, '重复'),
      0, '同态（HANDLED→HANDLED）应跳过返回 0'
    )
    assert.equal((await shareReportRepository.findById(String(row.id)))?.handleNote, '已核实', '同态跳过不覆盖备注')

    assert.equal(await shareReportRepository.updateStatus('t14d_no_such_id', REPORT_STATUS.HANDLED, null), 0)
  })
})

test('⑤ updateStatusBatch：部分同态自然跳过', async () => {
  await withTransaction(async () => {
    const rows = []
    for (let i = 0; i < 3; i++) {
      rows.push(
        await shareReportRepository.createReport({
          reportShareId: `t14d_${Date.now()}_${i}`.slice(0, 32),
          reportType: 'infringement', reason: `批量行${i}`, contact: null
        })
      )
    }
    // 预置第 3 行为「目标状态本身」（IGNORED）：同态跳过语义 = status<>目标 才更新
    await shareReportRepository.updateStatus(String(rows[2].id), REPORT_STATUS.IGNORED, '预置')

    const affected = await shareReportRepository.updateStatusBatch(
      rows.map((r) => String(r.id)),
      REPORT_STATUS.IGNORED,
      '批量忽略'
    )
    assert.equal(affected, 2, '两行 PENDING 生效，目标态本身行同态跳过')

    const again = await shareReportRepository.updateStatusBatch(
      rows.map((r) => String(r.id)), REPORT_STATUS.IGNORED, null
    )
    assert.equal(again, 0, '全同态后批量应返回 0')
    assert.equal((await shareReportRepository.findById(String(rows[2].id)))?.handleNote, '预置',
      '同态行备注不得被覆盖')
  })
})

test('⑥ countByStatus 分组计数', async () => {
  await withTransaction(async () => {
    const shareId = `t14d_${Date.now()}`.slice(0, 32)
    const a = await shareReportRepository.createReport({
      reportShareId: shareId, reportType: 'infringement', reason: '组1', contact: null
    })
    const b = await shareReportRepository.createReport({
      reportShareId: shareId, reportType: 'infringement', reason: '组2', contact: null
    })
    await shareReportRepository.updateStatus(String(b.id), REPORT_STATUS.IGNORED, null)

    const groups = await shareReportRepository.countByStatus()
    const byStatus = new Map(groups.map((g) => [Number(g.status), Number(g.c)]))
    assert.ok((byStatus.get(REPORT_STATUS.PENDING) ?? 0) >= 1, 'PENDING 组计数应含本用例行')
    assert.ok((byStatus.get(REPORT_STATUS.IGNORED) ?? 0) >= 1, 'IGNORED 组计数应含本用例行')
    assert.ok(String(a.id) && byStatus.size >= 1, '分组结果非空')
  })
})
