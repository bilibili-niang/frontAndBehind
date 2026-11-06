/**
 * integration：MessageRepository（userMessage 消息盒子：已读标记/进度行/清理）
 *
 * 覆盖：
 *   ① create 截断语义（title≤190 / content≤1000）+ 默认未读；
 *   ② listByUser 分页 + unread 过滤 + createdAt 倒序；
 *   ③ unreadCount / markRead（只动本人未读指定 ids）/ markAllRead；
 *   ④ clearRead 硬删已读、未读保留；
 *   ⑤ updateContent 进度行原位更新（他人行返回 null）；
 *   ⑥ findAllStartedTasks title 模式匹配 + findAllByJobId + deleteReadBefore。
 *
 * userId 无 FK 约束（CHAR(32)），用 t14d 前缀唯一值。
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildUserMessageData } from '../fixtures'
import messageRepository from '../../../apps/crossPlatformBackend/src/repository/MessageRepository'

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

/** 行读取验证（MessageRepository 未继承 BaseRepository、无 findById——数据核对走 raw SELECT，不 mock 被测对象） */
async function rawRow(id: string): Promise<any> {
  const [rows] = await seq.query('SELECT * FROM `userMessage` WHERE `id` = :id', { replacements: { id } })
  return (rows as any[])[0] ?? null
}

test('① create 截断语义 + 默认未读', async () => {
  await withTransaction(async () => {
    const longTitle = '标'.repeat(300)
    const longContent = '内'.repeat(2000)
    const created: any = await messageRepository.create({
      userId: `t14d_${Date.now()}`.slice(0, 32),
      type: 'link-check',
      level: 'info',
      title: longTitle,
      content: longContent
    })
    assert.ok(created.id)
    assert.equal(created.title.length, 190, 'title 应截断到 190')
    assert.equal(created.content.length, 1000, 'content 应截断到 1000')
    assert.equal(created.status, 0, '默认未读')
    assert.ok(created.readAt == null, 'readAt 初始为空（undefined/null 均视为未读）')
  })
})

test('② listByUser 分页 + unread 过滤 + 倒序', async () => {
  const user = `t14d_msg_list_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  await withTransaction(async () => {
    const m1: any = await messageRepository.create({ userId: user, type: 't', level: 'info', title: '第1条' })
    // 跨秒创建：DATETIME 秒级精度 + id(UUID) 次级排序，同秒并列顺序不稳定
    await new Promise((resolve) => setTimeout(resolve, 1100))
    const m2: any = await messageRepository.create({ userId: user, type: 't', level: 'info', title: '第2条' })
    await messageRepository.create({ userId: `${user}x`, type: 't', level: 'info', title: '他人行' })

    const page = await messageRepository.listByUser(user, { current: 1, size: 10 })
    assert.equal(page.total, 2, '只计本人行')
    assert.equal(page.records[0].title, '第2条', 'createdAt 倒序（新在前）')
    assert.equal(page.records[1].title, '第1条')

    // 标记 m1 已读后 unread 过滤
    await messageRepository.markRead(user, [String(m1.id)])
    const unreadPage = await messageRepository.listByUser(user, { status: 'unread', current: 1, size: 10 })
    assert.equal(unreadPage.total, 1)
    assert.equal(unreadPage.records[0].title, '第2条')

    // 分页
    const p1 = await messageRepository.listByUser(user, { current: 1, size: 1 })
    assert.equal(p1.records.length, 1)
    assert.equal(p1.total, 2)
  })
})

test('③ unreadCount / markRead 只动本人未读指定行 / markAllRead', async () => {
  const user = `t14d_msg_mark_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  const stranger = `t14d_msg_str_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  await withTransaction(async () => {
    const a: any = await messageRepository.create({ userId: user, type: 't', level: 'info', title: 'A' })
    const b: any = await messageRepository.create({ userId: user, type: 't', level: 'info', title: 'B' })
    const other: any = await messageRepository.create({ userId: stranger, type: 't', level: 'info', title: '他人' })

    assert.equal(await messageRepository.unreadCount(user), 2)

    // 越权 id（他人行）不计入 affected
    assert.equal(await messageRepository.markRead(user, [String(a.id), String(other.id)]), 1, '他人行不可被标记')
    assert.equal(await messageRepository.unreadCount(user), 1, '只动本人的 a 行')
    assert.equal(await messageRepository.unreadCount(stranger), 1, '他人行未读数不受影响')
    assert.ok((await rawRow(String(a.id))).readAt, '已读行应带 readAt')

    // 已读行再次标记：affected 0（status=0 条件过滤）
    assert.equal(await messageRepository.markRead(user, [String(a.id)]), 0)

    // 空数组：0
    assert.equal(await messageRepository.markRead(user, []), 0)

    assert.equal(await messageRepository.markAllRead(user), 1, 'markAllRead 只清本人剩余未读')
    assert.equal(await messageRepository.unreadCount(user), 0)
  })
})

test('④ clearRead：硬删本人已读行，未读与其他用户不受影响', async () => {
  const user = `t14d_msg_clr_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  await withTransaction(async () => {
    const read: any = await messageRepository.create({ userId: user, type: 't', level: 'info', title: '读' })
    const unread: any = await messageRepository.create({ userId: user, type: 't', level: 'info', title: '未读' })
    const strangerRow: any = await messageRepository.create({
      userId: `t14d_clr_other_${Date.now()}`.slice(0, 32), type: 't', level: 'info', title: '他人已读'
    })
    await messageRepository.markRead(user, [String(read.id)])
    await messageRepository.markRead(String(strangerRow.userId), [String(strangerRow.id)])

    const deleted = await messageRepository.clearRead(user)
    assert.equal(deleted, 1, '只删本人已读行')
    assert.equal(await rawRow(String(read.id)), null)
    assert.ok(await rawRow(String(unread.id)), '未读行保留')
    assert.ok(await rawRow(String(strangerRow.id)), '他人行保留')
  })
})

test('⑤ updateContent 进度行原位更新 + 越权返回 null', async () => {
  const user = `t14d_msg_uc_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  await withTransaction(async () => {
    const row: any = await messageRepository.create({
      userId: user, type: 'tmdb-enrich', level: 'info', title: '批量任务已开始', content: '第 0/10 条'
    })

    const updated = await messageRepository.updateContent(String(row.id), user, '第 5/10 条：星际穿越')
    assert.ok(updated, '本人行应更新成功')
    assert.equal(updated.content, '第 5/10 条：星际穿越')
    assert.equal(String(updated.id), String(row.id), '行 id 不变（前端按 id upsert）')
    assert.equal((await rawRow(String(row.id))).content, '第 5/10 条：星际穿越')

    assert.equal(
      await messageRepository.updateContent(String(row.id), `t14d_hacker_${Date.now()}`.slice(0, 32), '越权'),
      null,
      '他人 userId 组合应返回 null'
    )
    assert.equal(await messageRepository.updateContent('t14d_missing_id', user, 'x'), null, '不存在行返回 null')
  })
})

test('⑥ findAllStartedTasks 模式匹配 + findAllByJobId + deleteReadBefore', async () => {
  const user = `t14d_msg_all_${Date.now()}`.replace(/-/g, '').slice(0, 32)
  const jobId = `t14d_job_${Date.now()}`.slice(0, 32)
  await withTransaction(async () => {
    const started: any = await messageRepository.create({
      userId: user, type: 't', level: 'info', title: '批量任务已开始', jobId
    })
    const done: any = await messageRepository.create({
      userId: user, type: 't', level: 'success', title: '批量任务已完成', jobId
    })
    await messageRepository.create({ userId: user, type: 't', level: 'info', title: '普通通知', jobId })
    const failedOld: any = await messageRepository.create({
      userId: user, type: 't', level: 'error', title: '任务已失败', jobId
    })

    const startedRows = await messageRepository.findAllStartedTasks()
    const ids = startedRows.map((r) => String(r.id))
    assert.ok(ids.includes(String(started.id)) && ids.includes(String(done.id)) && ids.includes(String(failedOld.id)),
      '开始/完成/失败标题行应命中模式')
    assert.ok(!startedRows.some((r) => r.title === '普通通知'), '普通标题不应命中')

    const byJob = await messageRepository.findAllByJobId(user, jobId)
    assert.equal(byJob.length, 4, 'jobId 回查应含 4 行（时间正序）')
    const times = byJob.map((r) => new Date(r.createdAt).getTime())
    assert.deepEqual(times, [...times].sort((a, b) => a - b), 'createdAt ASC')

    // deleteReadBefore：标读 done + 旧 createdAt → 删除；未读与普通行保留
    await messageRepository.markRead(user, [String(done.id), String(failedOld.id)])
    // 把 done 行 createdAt 打到 8 天前（直接 UPDATE 数据准备，不绕过被测对象）
    await seq.query('UPDATE `userMessage` SET `createdAt` = DATE_SUB(NOW(), INTERVAL 8 DAY) WHERE `id` = :id', {
      replacements: { id: String(done.id) }
    })
    const removed = await messageRepository.deleteReadBefore(new Date(Date.now() - 7 * 86400_000))
    assert.ok(removed >= 1, '应删掉过期已读行')
    assert.equal(await rawRow(String(done.id)), null, '过期已读行应被删')
    assert.ok(await rawRow(String(failedOld.id)), '新已读行保留')
  })
})
