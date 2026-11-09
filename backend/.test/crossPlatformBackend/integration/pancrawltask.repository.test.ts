/**
 * integration：PanCrawlTaskRepository（pan_crawl_task 爬取任务：状态探针/冷却/僵尸清理/乐观失败标记）
 *
 * 覆盖：
 *   ① findStatusById 轻量状态探针（存在/不存在 null）；
 *   ② findRecentAutoKeywords：keywords JSON 数组解析 + 非法 JSON 与 null 跳过 + 去空白；
 *   ③ findStaleTasks：pending/running 且 updatedAt 超阈（数据准备用 raw UPDATE 打旧 updatedAt）；
 *   ④ failStaleAtomically：乐观条件（预期状态匹配生效 / 不匹配 false 且不落库）；
 *   ⑤ listRecentWithErrors：createdAt 倒序 + limit + 投影；
 *   ⑥ Base CRUD + 状态流转。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildPanCrawlTaskData } from '../fixtures'
import panCrawlTaskRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/PanCrawlTaskRepository'

// 可测性缺陷记录：PanCrawlTaskRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const panCrawlTaskRepository = new panCrawlTaskRepositoryRaw()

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

test('① findStatusById：只取 status 的轻量探针', async () => {
  await withTransaction(async () => {
    const task: any = await panCrawlTaskRepository.create(buildPanCrawlTaskData({ status: 'running' }))
    assert.equal(await panCrawlTaskRepository.findStatusById(String(task.id)), 'running')

    const done = await panCrawlTaskRepository.create(buildPanCrawlTaskData({ status: 'done' }))
    assert.equal(await panCrawlTaskRepository.findStatusById(String(done.id)), 'done')
    assert.equal(await panCrawlTaskRepository.findStatusById('t14d_missing_task'), null)
  })
})

test('② findRecentAutoKeywords：JSON 解析 + 非法/空值跳过 + 去空白', async () => {
  await withTransaction(async () => {
    const fresh = new Date(Date.now() - 3600_000)
    await panCrawlTaskRepository.create(
      buildPanCrawlTaskData({ keywords: JSON.stringify(['星际穿越', '  盗梦空间 ']), createdAt: fresh })
    )
    await panCrawlTaskRepository.create(
      buildPanCrawlTaskData({ keywords: '{not-valid-json', createdAt: fresh })
    )
    await panCrawlTaskRepository.create(buildPanCrawlTaskData({ keywords: null, createdAt: fresh }))

    const keywords = await panCrawlTaskRepository.findRecentAutoKeywords(7)
    assert.ok(keywords.includes('星际穿越'), '合法数组元素应被收集')
    assert.ok(keywords.includes('盗梦空间'), '元素应去首尾空白')
    assert.ok(!keywords.includes('{not-valid-json'), '非法 JSON 行应被跳过')
    assert.ok(keywords.length >= 2)
  })
})

test('③ findStaleTasks：pending/running + updatedAt 超阈窗口', async () => {
  const uid = Date.now()
  await withTransaction(async () => {
    const staleRunning: any = await panCrawlTaskRepository.create(
      buildPanCrawlTaskData({ status: 'running', createdBy: `t14d_${uid}`.slice(0, 32) })
    )
    const freshPending: any = await panCrawlTaskRepository.create(
      buildPanCrawlTaskData({ status: 'pending', createdBy: `t14d_${uid}`.slice(0, 32) })
    )
    const staleDone: any = await panCrawlTaskRepository.create(
      buildPanCrawlTaskData({ status: 'done', createdBy: `t14d_${uid}`.slice(0, 32) })
    )

    // 数据准备：把 stale 行 updatedAt 打到 3 小时前（done 行同打旧时间用于证明状态过滤）
    for (const row of [staleRunning, staleDone]) {
      await seq.query(
        'UPDATE `pan_crawl_task` SET `updatedAt` = DATE_SUB(NOW(), INTERVAL 3 HOUR) WHERE `id` = :id',
        { replacements: { id: String(row.id) } }
      )
    }

    const stale1h = await panCrawlTaskRepository.findStaleTasks(60)
    const ids1h = stale1h.map((r) => String(r.id))
    assert.ok(ids1h.includes(String(staleRunning.id)), '3h 前的 running 行应判僵尸')
    assert.ok(!ids1h.includes(String(freshPending.id)), '新 pending 行不在 1h 阈值僵尸列')
    assert.ok(!ids1h.includes(String(staleDone.id)), 'done 行不参与僵尸判定（状态过滤）')

    const stale4h = await panCrawlTaskRepository.findStaleTasks(240)
    assert.ok(!stale4h.some((r) => String(r.id) === String(staleRunning.id)), '4h 阈值下 3h 旧行不算僵')
  })
})

test('④ failStaleAtomically：乐观条件命中/不匹配', async () => {
  await withTransaction(async () => {
    const task: any = await panCrawlTaskRepository.create(buildPanCrawlTaskData({ status: 'running' }))

    const ok = await panCrawlTaskRepository.failStaleAtomically(String(task.id), 'running', {
      status: 'failed',
      errorMessage: '外部终止',
      finishedAt: new Date()
    })
    assert.equal(ok, true, '预期状态匹配应生效')
    const after: any = await panCrawlTaskRepository.findById(String(task.id))
    assert.equal(after.status, 'failed')
    assert.equal(after.errorMessage, '外部终止')
    assert.ok(after.finishedAt)

    // 状态已变 failed，再用 running 期望 → false 且不落库
    const again = await panCrawlTaskRepository.failStaleAtomically(String(task.id), 'running', {
      status: 'failed',
      errorMessage: '不应覆盖',
      finishedAt: new Date()
    })
    assert.equal(again, false)
    assert.equal((await panCrawlTaskRepository.findById(String(task.id)) as any).errorMessage, '外部终止',
      '不匹配时不得覆盖错误信息')
  })
})

test('⑤ listRecentWithErrors：倒序 + limit + 投影', async () => {
  await withTransaction(async () => {
    const uid = Date.now()
    // 已知缺陷（文档 §12）：仓储只按 createdAt DESC 排序，无 id 次级排序——同秒创建会乱序。
    // 这里用显式时间戳锁定「新→旧」契约，避免同秒并列导致用例随机失败（不改业务代码）。
    const a: any = await panCrawlTaskRepository.create(
      buildPanCrawlTaskData({
        status: 'failed',
        errorMessage: `err_a_${uid}`,
        createdBy: `t14d_${uid}`.slice(0, 32),
        createdAt: new Date(uid - 2000)
      } as any)
    )
    const b: any = await panCrawlTaskRepository.create(
      buildPanCrawlTaskData({
        status: 'failed',
        errorMessage: `err_b_${uid}`,
        createdBy: `t14d_${uid}`.slice(0, 32),
        createdAt: new Date(uid - 1000)
      } as any)
    )

    const rows = await panCrawlTaskRepository.listRecentWithErrors(1)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].errorMessage, `err_b_${uid}`, '新→旧，limit 1 应取最新的 b 行')
    assert.ok('status' in rows[0], '投影应含 status')
    assert.ok(a.id) // a 已入库（倒序里被 limit 排除）
  })
})

test('⑥ Base CRUD + 状态流转', async () => {
  await withTransaction(async () => {
    const created: any = await panCrawlTaskRepository.create(buildPanCrawlTaskData({ mode: 'manual' }))
    assert.ok(created.id)
    assert.equal(created.status, 'pending', '默认 pending')

    // 手动状态流转 pending→running→done（runTask 热路径口径）
    await panCrawlTaskRepository.update(String(created.id), { status: 'running', processedKeywords: 3 })
    let row: any = await panCrawlTaskRepository.findById(String(created.id))
    assert.equal(row.status, 'running')
    assert.equal(row.processedKeywords, 3)

    await panCrawlTaskRepository.update(String(created.id), {
      status: 'done',
      panLinkCount: 7,
      extractedCount: 7,
      importedCount: 5,
      duplicateCount: 2,
      finishedAt: new Date()
    })
    row = await panCrawlTaskRepository.findById(String(created.id))
    assert.equal(row.status, 'done')
    assert.equal(row.importedCount, 5)
    assert.ok(row.finishedAt)

    assert.equal(await panCrawlTaskRepository.deleteById(String(created.id)), 1)
    assert.equal(await panCrawlTaskRepository.findById(String(created.id)), null)
  })
})
