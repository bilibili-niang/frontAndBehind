/**
 * DataCleanService 单元测试（方案 §5 svc 矩阵：清理窗口/保留期计算逻辑）
 *
 * 覆盖：
 *   ① cleanCronLogs 保留期换算（默认 90 天 / 0·NaN 兜底 90 / 负数钳 1 / 小数向下取整），cutoff 断言
 *   ② cleanAppLog 超上限分批删 + OPTIMIZE 动作编排（未超限不动作 / 超限 cleanToSize+compactTable）
 *   ③ cleanReadMessages 已读保留期换算（未读不清理语义由仓储 where 保证，此处断言 cutoff）
 *   ④ purgeDeadNoTree 清理条件组装（deletedAt=null + linkStatus=2 + hasTree=0 + force）
 * 手法：Repository 原型方法 / messageRepository 单例 / db.models.Share 静态方法就地补丁；零真实写库。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/DataCleanService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { cleanCronLogs, cleanAppLog, cleanReadMessages, purgeDeadNoTree } from '../../../../apps/crossPlatformBackend/src/service/DataCleanService'
import CronLogRepository from '../../../../apps/crossPlatformBackend/src/repository/CronLogRepository'
import AppLogRepository from '../../../../apps/crossPlatformBackend/src/repository/AppLogRepository'
import messageRepository from '../../../../apps/crossPlatformBackend/src/repository/MessageRepository'
import db from '../../../../apps/crossPlatformBackend/src/config/db'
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

const DAY = 24 * 60 * 60 * 1000

/** 断言 cutoff ≈ now - days 天（允许秒级时钟差） */
function assertCutoffDays(cutoff: Date, days: number): void {
  const expected = Date.now() - days * DAY
  const delta = Math.abs(expected - cutoff.getTime())
  assert.ok(delta < 5000, `cutoff 应 ≈ now-${days}d，偏差 ${delta}ms 过大`)
}

test('① cleanCronLogs 默认保留 90 天，返回删除行数', async () => {
  const p = patcher()
  const captured: Date[] = []
  p.add(CronLogRepository.prototype as any, 'deleteBefore', async (cutoff: Date) => {
    captured.push(cutoff)
    return 42
  })
  try {
    assert.equal(await cleanCronLogs(), 42)
    assert.equal(captured.length, 1)
    assertCutoffDays(captured[0], 90)
  } finally {
    p.restore()
  }
})

test('② cleanCronLogs 保留期归一：0/NaN 兜底 90，负数钳 1，小数向下取整', async () => {
  const p = patcher()
  const captured: Array<{ arg: unknown; days: number }> = []
  p.add(CronLogRepository.prototype as any, 'deleteBefore', async (cutoff: Date) => {
    const expected = Date.now()
    const days = Math.round((expected - cutoff.getTime()) / DAY)
    captured.push({ arg: cutoff, days })
    return 0
  })
  try {
    await cleanCronLogs(0)
    await cleanCronLogs(Number.NaN)
    await cleanCronLogs(-3)
    await cleanCronLogs(2.9)
    assert.deepEqual(
      captured.map((c) => c.days),
      [90, 90, 1, 2],
      '0/NaN→90（||兜底）、负数→Math.max(1,..)、2.9→floor(2.9)=2'
    )
  } finally {
    p.restore()
  }
})

test('③ cleanAppLog 未超上限：不清理不压缩，仅返回观测值', async () => {
  const p = patcher()
  const sizes = [80, 80]
  const actions: string[] = []
  p.add(AppLogRepository.prototype as any, 'getSizeMB', async () => sizes.shift())
  p.add(AppLogRepository.prototype as any, 'cleanToSize', async () => {
    actions.push('cleanToSize')
    return 0
  })
  p.add(AppLogRepository.prototype as any, 'compactTable', async () => {
    actions.push('compactTable')
  })
  try {
    const result = await cleanAppLog(100, 50)
    assert.deepEqual(result, { deleted: 0, beforeMB: 80, afterMB: 80 })
    assert.deepEqual(actions, [], '80MB < 100MB 上限不得触发任何写动作')
  } finally {
    p.restore()
  }
})

test('④ cleanAppLog 超上限：cleanToSize(目标) + compactTable 依次执行', async () => {
  const p = patcher()
  const sizes = [200, 60]
  const actions: string[] = []
  p.add(AppLogRepository.prototype as any, 'getSizeMB', async () => sizes.shift())
  p.add(AppLogRepository.prototype as any, 'cleanToSize', async (target: number) => {
    actions.push(`cleanToSize:${target}`)
    return 123
  })
  p.add(AppLogRepository.prototype as any, 'compactTable', async () => {
    actions.push('compactTable')
  })
  try {
    const result = await cleanAppLog(100, 50)
    assert.deepEqual(result, { deleted: 123, beforeMB: 200, afterMB: 60 })
    assert.deepEqual(actions, ['cleanToSize:50', 'compactTable'], '超限必须先删至目标再物理压缩')
  } finally {
    p.restore()
  }
})

test('⑤ cleanReadMessages 默认保留 30 天已读；归一口径与 cron 日志一致', async () => {
  const p = patcher()
  const captured: Date[] = []
  p.add(messageRepository as any, 'deleteReadBefore', async (cutoff: Date) => {
    captured.push(cutoff)
    return 7
  })
  try {
    assert.equal(await cleanReadMessages(), 7)
    assertCutoffDays(captured[0], 30)
    await cleanReadMessages(-1)
    assertCutoffDays(captured[1], 1, )
  } finally {
    p.restore()
  }
})

test('⑥ purgeDeadNoTree：只删「确定性失效且无树」的未删除资源（force 硬删）', async () => {
  const p = patcher()
  const captured: any[] = []
  const Share = (db as any).models.Share
  assert.ok(Share, '前置：db.models.Share 已注册')
  p.add(Share, 'destroy', async (args: any) => {
    captured.push(args)
    return 5
  })
  try {
    assert.equal(await purgeDeadNoTree(), 5)
    assert.deepEqual(captured[0].where, { deletedAt: null, linkStatus: 2, hasTree: 0 })
    assert.equal(captured[0].force, true)
  } finally {
    p.restore()
  }
})
