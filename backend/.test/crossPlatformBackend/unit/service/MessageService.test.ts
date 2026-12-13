/**
 * MessageService 单元测试（方案 §5 svc 矩阵：已读/未读状态流转 + 任务事件消息纯逻辑）
 *
 * 覆盖：
 *   ① list 分页规范化（非法值兜底 / size 上限 100 / status='unread' 透传 / pages 计算）
 *   ② notifyTaskEvent：落库成功经内存事件总线 WS 发布并返回行 id；落库失败只记日志返回 null
 *   ③ updateTaskProgress：行存在发布进度、行不存在静默返回、仓储异常不外抛
 *   ④ markRead 过滤空 id；markAllRead / clearRead / unreadCount 透传
 *   ⑤ finalizeStaleProgressMessages：按 userId:jobId 分组、有终态跳过、无终态追加中断说明
 *   ⑥ taskLog：404 分支与未知 job type 早返回（不触达 AppLogRepository/Share）
 * 手法：messageRepository 单例方法就地补丁；WS 断言走真实内存事件总线 subscribe（零网络）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/MessageService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { messageService } from '../../../../apps/crossPlatformBackend/src/service/Message/MessageService'
import messageRepository from '../../../../apps/crossPlatformBackend/src/repository/MessageRepository'
import { realtimeEventBus } from '../../../../apps/crossPlatformBackend/src/realtime/eventBus'
import { createUserMessageEventKey } from '../../../../apps/crossPlatformBackend/src/realtime/eventKey'
import { BusinessError } from '../../../../apps/crossPlatformBackend/src/utils'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => {
    obj[key] = original
  }
}

function patcher() {
  const fns: Array<() => void> = []
  return {
    add(obj: any, key: string, fake: unknown) {
      fns.push(patch(obj, key, fake))
    },
    restore() {
      for (const fn of fns.reverse()) fn()
    }
  }
}

/** 行对象假件：带 get({plain:true}) 形态（对齐 Sequelize 实例读取面） */
function fakeRow(plain: Record<string, unknown>) {
  return { get: (opts: any) => (opts?.plain ? plain : plain) }
}

test('① list 分页规范化：非法兜底 / size 上限 100 / unread 过滤透传', async () => {
  const p = patcher()
  const calls: any[] = []
  p.add(messageRepository as any, 'listByUser', async (userId: string, opts: any) => {
    calls.push({ userId, opts })
    return { records: [{ id: 'm1' }], total: 25 }
  })
  try {
    const r1 = await messageService.list('u1', { current: 'junk', size: '500', status: 'unread' })
    assert.equal(r1.current, 1, '非法 current 兜底 1')
    assert.equal(r1.size, 100, 'size 上限钳制 100（防恶意大分页拖库）')
    assert.equal(r1.total, 25)
    assert.equal(r1.pages, Math.ceil(25 / 100))
    assert.deepEqual(calls[0].opts, { status: 'unread', current: 1, size: 100 })

    const r2 = await messageService.list('u2', { current: '2.9', size: '10', status: 'all' })
    assert.equal(r2.current, 2, '小数页码向下取整')
    assert.equal(r2.size, 10)
    assert.deepEqual(calls[1].opts, { status: undefined, current: 2, size: 10 }, '非 unread 不带 status 过滤')

    const r3 = await messageService.list('u3', {})
    assert.equal(r3.current, 1)
    assert.equal(r3.size, 20, 'size 缺省 20')
    assert.equal(r3.pages, 2, 'ceil(25/20)=2')
  } finally {
    p.restore()
  }
})

test('② notifyTaskEvent：落库成功返回行 id 并经事件总线发布', async () => {
  const p = patcher()
  const plain = { id: 'm-1', userId: 'u-ws', type: 'link-check', level: 'info', title: '任务已开始', content: null, jobId: 'j1', status: 0, readAt: null, createdAt: new Date() }
  p.add(messageRepository as any, 'create', async (input: any) => {
    assert.equal(input.userId, 'u-ws')
    return fakeRow(plain)
  })
  const seen: any[] = []
  const unsubscribe = realtimeEventBus.subscribe(createUserMessageEventKey('u-ws'), async (e) => {
    seen.push(e)
  })
  try {
    const id = await messageService.notifyTaskEvent({ userId: 'u-ws', type: 'link-check', level: 'info', title: '任务已开始', jobId: 'j1' })
    assert.equal(id, 'm-1')
    assert.equal(seen.length, 1, 'WS 事件应发布一次')
    assert.equal(seen[0].data.id, 'm-1')
  } finally {
    unsubscribe()
    p.restore()
  }
})

test('③ notifyTaskEvent：落库失败只记日志返回 null（消息是旁路不打断任务）', async () => {
  const p = patcher()
  p.add(messageRepository as any, 'create', async () => {
    throw new Error('db-down')
  })
  try {
    const id = await messageService.notifyTaskEvent({ userId: 'u1', type: 'link-check', level: 'info', title: 'x' })
    assert.equal(id, null)
  } finally {
    p.restore()
  }
})

test('④ updateTaskProgress：行存在发布 / 行不存在不发布 / 异常吞掉', async () => {
  const p = patcher()
  const plainRow = { id: 'm-2', content: '第 2/5 条：xxx' }
  p.add(messageRepository as any, 'updateContent', async (...args: any[]) => {
    if (args[0] === 'm-miss') return null
    if (args[0] === 'm-err') throw new Error('update-failed')
    return plainRow
  })
  const seen: any[] = []
  const unsubscribe = realtimeEventBus.subscribe(createUserMessageEventKey('u-p'), async (e) => {
    seen.push(e)
  })
  try {
    await messageService.updateTaskProgress({ messageId: 'm-2', userId: 'u-p', type: 'tmdb-enrich', content: '第 2/5 条：xxx' })
    assert.equal(seen.length, 1)
    assert.equal(seen[0].data.content, '第 2/5 条：xxx')

    seen.length = 0
    await messageService.updateTaskProgress({ messageId: 'm-miss', userId: 'u-p', type: 'tmdb-enrich', content: 'x' })
    assert.equal(seen.length, 0, '行不存在不得发布')

    await messageService.updateTaskProgress({ messageId: 'm-err', userId: 'u-p', type: 'tmdb-enrich', content: 'x' })
    assert.equal(seen.length, 0, '仓储异常只记日志不外抛')
  } finally {
    unsubscribe()
    p.restore()
  }
})

test('④-b finalizeTaskMessage：进行中消息原位升级终态，title/level/content 一并改写并 WS 推送', async () => {
  const p = patcher()
  const calls: any[] = []
  const plainRow = { id: 'm-3', title: 'AI 识别完成', level: 'info', content: '共 1 条：normal 1' }
  p.add(messageRepository as any, 'finalizeTaskMessage', async (...args: any[]) => {
    calls.push(args)
    if (args[0] === 'm-miss') return null
    return plainRow
  })
  const seen: any[] = []
  const unsubscribe = realtimeEventBus.subscribe(createUserMessageEventKey('u-f'), async (e) => {
    seen.push(e)
  })
  try {
    await messageService.finalizeTaskMessage({
      messageId: 'm-3',
      userId: 'u-f',
      type: 'ai-review',
      title: 'AI 识别完成',
      level: 'info',
      content: '共 1 条：normal 1'
    })
    assert.deepEqual(calls[0], ['m-3', 'u-f', { title: 'AI 识别完成', level: 'info', content: '共 1 条：normal 1' }])
    assert.equal(seen.length, 1)
    assert.equal(seen[0].data.title, 'AI 识别完成', '终态标题随 WS 推送（前端按 id upsert）')

    seen.length = 0
    await messageService.finalizeTaskMessage({
      messageId: 'm-miss', userId: 'u-f', type: 'ai-review', title: 'x', level: 'info', content: 'x'
    })
    assert.equal(seen.length, 0, '行不存在不得发布')
  } finally {
    unsubscribe()
    p.restore()
  }
})

test('⑤ markRead 过滤空 id；markAllRead / clearRead / unreadCount 透传', async () => {
  const p = patcher()
  const calls: any[] = []
  p.add(messageRepository as any, 'markRead', async (userId: string, ids: string[]) => {
    calls.push(['markRead', userId, ids])
    return ids.length
  })
  p.add(messageRepository as any, 'markAllRead', async (userId: string) => {
    calls.push(['markAllRead', userId])
    return 3
  })
  p.add(messageRepository as any, 'clearRead', async (userId: string) => {
    calls.push(['clearRead', userId])
    return 2
  })
  p.add(messageRepository as any, 'unreadCount', async (userId: string) => {
    calls.push(['unreadCount', userId])
    return 5
  })
  try {
    assert.equal(await messageService.markRead('u1', ['a', '', 'b', undefined as unknown as string]), 2, '空 id 必须被过滤')
    assert.deepEqual(calls[0], ['markRead', 'u1', ['a', 'b']])
    assert.equal(await messageService.markAllRead('u1'), 3)
    assert.equal(await messageService.clearRead('u1'), 2)
    assert.equal(await messageService.unreadCount('u1'), 5)
    assert.deepEqual(calls[1], ['markAllRead', 'u1'])
    assert.deepEqual(calls[2], ['clearRead', 'u1'])
    assert.deepEqual(calls[3], ['unreadCount', 'u1'])
  } finally {
    p.restore()
  }
})

test('⑥ finalizeStaleProgressMessages：有终态组跳过，无终态组追加中断说明', async () => {
  const p = patcher()
  p.add(messageRepository as any, 'findAllStartedTasks', async () => [
    // 组 1：u1:j1 有「完成」终态 → 跳过
    { id: 'a1', userId: 'u1', jobId: 'j1', title: '任务已开始', content: 'x' },
    { id: 'a2', userId: 'u1', jobId: 'j1', title: '任务完成', content: 'x' },
    // 组 2：u2:j2 无终态 → 最新开始行原位追加中断说明
    { id: 'b1', userId: 'u2', jobId: 'j2', title: '任务已开始', content: '第 1/3 条' },
    { id: 'b2', userId: 'u2', jobId: 'j2', title: '第 2/3 条：xxx', content: '第 2/3 条：xxx' }
  ])
  const updated: any[] = []
  p.add(messageRepository as any, 'updateContent', async (id: string, userId: string, content: string) => {
    updated.push({ id, userId, content })
    return { id }
  })
  try {
    const fixed = await messageService.finalizeStaleProgressMessages()
    assert.equal(fixed, 1, '仅组 2 需要修复')
    assert.deepEqual(updated, [
      { id: 'b2', userId: 'u2', content: '第 2/3 条：xxx\n（服务重启，任务已中断）' }
    ])
  } finally {
    p.restore()
  }
})

test('⑦ finalizeStaleProgressMessages：仓储异常返回 0 不外抛', async () => {
  const p = patcher()
  p.add(messageRepository as any, 'findAllStartedTasks', async () => {
    throw new Error('db-down')
  })
  try {
    assert.equal(await messageService.finalizeStaleProgressMessages(), 0)
  } finally {
    p.restore()
  }
})

test('⑧ taskLog：消息不存在抛 BusinessError 404', async () => {
  const p = patcher()
  p.add(messageRepository as any, 'findAllByJobId', async () => [])
  try {
    await assert.rejects(
      () => messageService.taskLog('u1', 'j-none'),
      (err: any) => {
        assert.ok(err instanceof BusinessError)
        assert.equal(err.code, 404)
        assert.match(err.message, /消息不存在/)
        return true
      }
    )
  } finally {
    p.restore()
  }
})

test('⑨ taskLog：未知 job type 早返回空日志（不触达 app_log / Share 查询）', async () => {
  const p = patcher()
  p.add(messageRepository as any, 'findAllByJobId', async () => [
    { id: 'm1', type: 'unknown-type', createdAt: new Date('2026-11-06T08:00:00Z') }
  ])
  try {
    const result = await messageService.taskLog('u1', 'j1')
    assert.deepEqual(result, { lines: [], start: null, finish: null })
  } finally {
    p.restore()
  }
})
