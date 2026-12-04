/**
 * DataCleanJob 单测（方案 §5 cron 行：清理窗口逻辑）
 *
 * 覆盖：保留期参数强制/兜底（cutoff 窗口计算）、app_log 超限/未超限分支、
 * hardDeleteDeadNoTree 开关分支、消息清理窗口、结果消息与 data 汇编、configSchema 契约。
 *
 * 测试手法（红线保障：「删除调用参数正确」而非真删）：
 * - DataCleanService 为具名函数导出（esbuild getter 冻结，不可直接补丁），
 *   改为原型级补丁其内部实例化的 repository（CronLogRepository/AppLogRepository），
 *   单例 messageRepository 用对象属性替换；purgeDeadNoTree 的 db.models.Share.destroy 同样补丁。
 * - job.execute 全程只触 stub，零真删、零真库。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/cron/dataClean.job.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { DataCleanJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs/dataClean.job'
import CronLogRepository from '../../../../apps/crossPlatformBackend/src/repository/CronLogRepository'
import AppLogRepository from '../../../../apps/crossPlatformBackend/src/repository/AppLogRepository'
import messageRepository from '../../../../apps/crossPlatformBackend/src/repository/MessageRepository'
import db from '../../../../apps/crossPlatformBackend/src/config/db'
import type { JobContext } from '../../../../apps/crossPlatformBackend/src/cron/types'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import log4js from 'log4js'

// ---------- 原型/属性补丁（含还原快照） ----------
const origDeleteBefore = CronLogRepository.prototype.deleteBefore
const origGetSizeMB = AppLogRepository.prototype.getSizeMB
const origCleanToSize = AppLogRepository.prototype.cleanToSize
const origCompactTable = AppLogRepository.prototype.compactTable
const origMsgDeleteReadBefore = (messageRepository as any).deleteReadBefore
const origShareDestroy = (db.models.Share as any).destroy

/** 记录器：每个用例前重置 */
const rec = {
  cronDeleteBefore: [] as any[],
  msgDeleteReadBefore: [] as any[],
  cleanToSize: [] as any[],
  compactTable: 0,
  shareDestroy: [] as any[]
}

/** 可编程 app_log 当前大小（MB） */
let appLogSizeMB = 0

before(() => {
  patchNetworkGuard()

  ;(CronLogRepository.prototype as any).deleteBefore = async (date: Date) => {
    rec.cronDeleteBefore.push(date)
    return 12
  }
  ;(AppLogRepository.prototype as any).getSizeMB = async () => appLogSizeMB
  ;(AppLogRepository.prototype as any).cleanToSize = async (target: number) => {
    rec.cleanToSize.push(target)
    return 500
  }
  ;(AppLogRepository.prototype as any).compactTable = async () => {
    rec.compactTable++
  }
  ;(messageRepository as any).deleteReadBefore = async (date: Date) => {
    rec.msgDeleteReadBefore.push(date)
    return 7
  }
  ;(db.models.Share as any).destroy = async (args: any) => {
    rec.shareDestroy.push(args)
    return 3
  }
})

after(async () => {
  CronLogRepository.prototype.deleteBefore = origDeleteBefore
  AppLogRepository.prototype.getSizeMB = origGetSizeMB
  AppLogRepository.prototype.cleanToSize = origCleanToSize
  AppLogRepository.prototype.compactTable = origCompactTable
  ;(messageRepository as any).deleteReadBefore = origMsgDeleteReadBefore
  ;(db.models.Share as any).destroy = origShareDestroy
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

const job = new DataCleanJob()
const ctx: JobContext = { logId: 't-log', jobId: 't-job', triggerType: 'scheduled' }
const resetRec = () => {
  rec.cronDeleteBefore.length = 0
  rec.msgDeleteReadBefore.length = 0
  rec.cleanToSize.length = 0
  rec.compactTable = 0
  rec.shareDestroy.length = 0
}

test('① 清理窗口计算：logRetentionDays=7 → cron_log 删除 cutoff ≈ now-7 天，删除数回填 data.deleted', async () => {
  resetRec()
  const before = Date.now()
  const res = await job.execute({ logRetentionDays: 7, appLogMaxSizeMB: 100, appLogTargetSizeMB: 50, messageReadRetentionDays: 30 }, ctx)
  const after = Date.now()

  assert.equal(rec.cronDeleteBefore.length, 1)
  const cutoff = rec.cronDeleteBefore[0] as Date
  const expectedMin = before - 7 * 24 * 60 * 60 * 1000
  const expectedMax = after - 7 * 24 * 60 * 60 * 1000
  assert.ok(cutoff.getTime() >= expectedMin - 1000, 'cutoff 不应早于 now-7d')
  assert.ok(cutoff.getTime() <= expectedMax + 1000, 'cutoff 不应晚于 now-7d')

  assert.equal(res.success, true)
  assert.equal(res.data!.deleted, 12, 'repository 返回的删除数应回填')
  assert.match(res.message, /保留 7 天/)
})

test('② 保留期兜底/强制：0 → 默认 90 天；负数 → 强制 1 天；非法字符串 → 默认 90 天', async () => {
  const before = Date.now()

  // 0 落入「0 || 90」兜底 → 90 天
  resetRec()
  await job.execute({ logRetentionDays: 0 }, ctx)
  assert.ok(Math.abs((rec.cronDeleteBefore[0] as Date).getTime() - (before - 90 * 24 * 60 * 60 * 1000)) < 5000, '0 → 默认 90 天')

  // 负数是 truthy → Math.max(1, -5) = 1 天
  resetRec()
  await job.execute({ logRetentionDays: -5 }, ctx)
  assert.ok(Math.abs((rec.cronDeleteBefore[0] as Date).getTime() - (before - 1 * 24 * 60 * 60 * 1000)) < 5000, '负数 → 强制 1 天')

  // 'abc' → Number NaN → NaN || 90 → 90 天
  resetRec()
  await job.execute({ logRetentionDays: 'abc' as any }, ctx)
  assert.ok(Math.abs((rec.cronDeleteBefore[0] as Date).getTime() - (before - 90 * 24 * 60 * 60 * 1000)) < 5000, '非法字符串 → 默认 90 天')
})

test('③ app_log 超限分支：200MB > 上限 100MB → 分批删除至目标 30MB + OPTIMIZE 压缩', async () => {
  resetRec()
  appLogSizeMB = 200
  const res = await job.execute(
    { logRetentionDays: 90, appLogMaxSizeMB: 100, appLogTargetSizeMB: 30, messageReadRetentionDays: 30 },
    ctx
  )

  assert.deepEqual(rec.cleanToSize, [30], 'cleanToSize 应收到目标大小 30')
  assert.equal(rec.compactTable, 1, '超限后应执行一次 OPTIMIZE 压缩')
  assert.match(res.message, /超限/)
  assert.equal(res.data!.appLogDeleted, 500)
  assert.equal(res.data!.appLogSizeMB, 200)
})

test('④ app_log 未超限分支：50MB < 上限 100MB → 不删除不压缩，消息标注「未超限」', async () => {
  resetRec()
  appLogSizeMB = 50
  const res = await job.execute(
    { logRetentionDays: 90, appLogMaxSizeMB: 100, appLogTargetSizeMB: 30, messageReadRetentionDays: 30 },
    ctx
  )

  assert.equal(rec.cleanToSize.length, 0, '未超限不应调用 cleanToSize')
  assert.equal(rec.compactTable, 0, '未超限不应压缩')
  assert.match(res.message, /未超限/)
})

test('⑤ 消息清理窗口：messageReadRetentionDays=14 → deleteReadBefore cutoff ≈ now-14 天', async () => {
  resetRec()
  const before = Date.now()
  const res = await job.execute({ logRetentionDays: 90, appLogMaxSizeMB: 100, appLogTargetSizeMB: 50, messageReadRetentionDays: 14 }, ctx)

  assert.equal(rec.msgDeleteReadBefore.length, 1)
  const cutoff = rec.msgDeleteReadBefore[0] as Date
  assert.ok(Math.abs(cutoff.getTime() - (before - 14 * 24 * 60 * 60 * 1000)) < 5000)
  assert.equal(res.data!.messageDeleted, 7)
  assert.match(res.message, /已读消息删除 7 条（保留 14 天）/)
})

test('⑥ 硬删开关：hardDeleteDeadNoTree=false → 不触 Share.destroy；缺省（默认 true）→ 仅删 linkStatus=2 且无树', async () => {
  // 关闭开关
  resetRec()
  const off = await job.execute({ logRetentionDays: 90, hardDeleteDeadNoTree: false }, ctx)
  assert.equal(rec.shareDestroy.length, 0, '开关关闭不应硬删')
  assert.equal(off.data!.deadPurged, 0)

  // 缺省 = true：断言删除口径参数
  resetRec()
  const on = await job.execute({ logRetentionDays: 90 }, ctx)
  assert.equal(rec.shareDestroy.length, 1)
  const args = rec.shareDestroy[0]
  assert.equal(args.force, true, '硬删应 force:true')
  assert.deepEqual(args.where, { deletedAt: null, linkStatus: 2, hasTree: 0 }, '只删「确定性失效(2) 且无树」——不动 3=ERROR')
  assert.equal(on.data!.deadPurged, 3, 'stub 返回的删除数应回填')
  assert.match(on.message, /失效无树硬删 3 条/)
})

test('⑦ configSchema 契约：默认值与 min 边界（validateConfig 联动）', () => {
  const schema = job.getConfigSchema()
  const fieldOf = (key: string) => schema.fields.find(f => f.key === key)!
  assert.equal(fieldOf('logRetentionDays').default, 90)
  assert.equal(fieldOf('logRetentionDays').min, 1)
  // 2026-12-04 P1 口径统一：100/50 → 40/15（对齐 cron 遗留配置与工作流节点默认值）
  assert.equal(fieldOf('appLogMaxSizeMB').default, 40)
  assert.equal(fieldOf('appLogTargetSizeMB').default, 15)
  assert.equal(fieldOf('messageReadRetentionDays').default, 30)
  assert.equal(fieldOf('hardDeleteDeadNoTree').default, true)

  // BaseJob.validateConfig 按 schema 生效：0.5 < min 1 → 报错
  const { valid, errors } = job.validateConfig({ logRetentionDays: 0.5 })
  assert.equal(valid, false)
  assert.ok(errors.some(e => /日志保留天数 不能小于 1/.test(e)))
})
