/**
 * ContentDedupJob 去重判定单测（方案 §5 cron 行：指纹/去重计算）
 *
 * 覆盖：冗余组「可下架数」计算（组内 orderedIds.length-1 求和）、dryRun 分支（只统计不下架）、
 * run 聚合（groups/offline/kept）、applyGroup 保留首位下架其余（含 where 口径断言）、
 * 单条组零下架、无冗余分支、configSchema 契约。
 *
 * 测试手法（红线保障）：contentDedupService 为单例对象 → 实例方法替换
 * findRedundantGroups/applyGroup；applyGroup 底层 db.models.Share.update 同步补丁，
 * 全程只断言调用参数，不真改库。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/cron/contentDedup.job.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { ContentDedupJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs/contentDedup.job'
import { contentDedupService } from '../../../../apps/crossPlatformBackend/src/service/Share/ContentDedupService'
import type { DedupGroupRow } from '../../../../apps/crossPlatformBackend/src/service/Share/ContentDedupService'
import db from '../../../../apps/crossPlatformBackend/src/config/db'
import type { JobContext } from '../../../../apps/crossPlatformBackend/src/cron/types'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import log4js from 'log4js'

const svc = contentDedupService as any
const origFindGroups = svc.findRedundantGroups
const origApplyGroup = svc.applyGroup
const origShareUpdate = (db.models.Share as any).update

const rec = { shareUpdate: [] as any[], applyCalls: [] as DedupGroupRow[] }
let groups: DedupGroupRow[] = []
let applyResults: number[] = []

before(() => {
  patchNetworkGuard()
  svc.findRedundantGroups = async () => groups
  svc.applyGroup = async (g: DedupGroupRow) => {
    rec.applyCalls.push(g)
    return applyResults.shift() ?? 0
  }
  ;(db.models.Share as any).update = async (...args: any[]) => {
    rec.shareUpdate.push(args)
    return [args[1]?.where?.id?.length ?? 0]
  }
})

after(async () => {
  svc.findRedundantGroups = origFindGroups
  svc.applyGroup = origApplyGroup
  ;(db.models.Share as any).update = origShareUpdate
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

const job = new ContentDedupJob()
const ctx: JobContext = { logId: 't-log', jobId: 't-job', triggerType: 'scheduled' }

const resetRec = () => {
  rec.shareUpdate.length = 0
  rec.applyCalls.length = 0
}

/** 组工厂：四重相同指纹（同平台+同大小+同文件数+同首文件名） */
const groupOf = (platform: string, size: number, ids: string[], fname = 'Movie.2026.mp4'): DedupGroupRow => ({
  platform,
  treeTotalSize: size,
  treeFileCount: 3,
  fname,
  orderedIds: ids
})

test('① 可下架数计算：组内 orderedIds.length-1 求和（3 人组 + 2 人组 → 3 条冗余）', async () => {
  resetRec()
  groups = [groupOf('quark', 1024, ['a', 'b', 'c']), groupOf('uc', 2048, ['d', 'e'])]
  applyResults = []
  const res = await job.execute({ dryRun: true }, ctx)

  assert.equal(res.success, true)
  assert.equal(res.data!.groups, 2)
  assert.equal(res.data!.removable, 3, '(3-1)+(2-1)=3')
  assert.match(res.message, /dryRun：2 组冗余，可下架 3 条（未执行）/)
})

test('② dryRun 只扫描不下架：applyGroup 不被调用（诊断模式零副作用）', async () => {
  resetRec()
  groups = [groupOf('quark', 1024, ['a', 'b'])]
  applyResults = [1]

  await job.execute({ dryRun: true }, ctx)
  assert.equal(rec.applyCalls.length, 0, 'dryRun 不应触发任何下架')
})

test('③ 正常执行：run 聚合 groups/offline/kept（2 组各下架 1 → 下架 2 保留 2）', async () => {
  resetRec()
  groups = [groupOf('quark', 1024, ['a', 'b']), groupOf('uc', 2048, ['c', 'd'])]
  applyResults = [1, 1]
  const res = await job.execute({ dryRun: false }, ctx)

  assert.equal(res.success, true)
  assert.equal(res.data!.groups, 2)
  assert.equal(res.data!.offline, 2)
  assert.equal((res.data as any).kept, 2)
  assert.match(res.message, /去重完成：2 组，下架 2 条/)
  assert.equal(rec.applyCalls.length, 2, '每组应各执行一次 applyGroup')
})

test('④ 无冗余分支：0 组 → 「无冗余」消息', async () => {
  resetRec()
  groups = []
  applyResults = []
  const res = await job.execute({ dryRun: false }, ctx)
  assert.equal(res.success, true)
  assert.match(res.message, /无冗余（扫描 0 组）/)
})

test('⑤ applyGroup 保留首位下架其余：update 只写 offlineIds 且带 status=0 口径', async () => {
  rec.shareUpdate.length = 0
  // 临时还原真实 applyGroup（before() 里的记录器 stub 只服务 job.execute 路径，本用例测真实现）
  svc.applyGroup = origApplyGroup
  try {
    const offline = await contentDedupService.applyGroup(groupOf('quark', 1024, ['a', 'b', 'c'], 'Movie.2026.mp4'))

    assert.equal(offline, 2, '下架 b、c 两条')
    assert.equal(rec.shareUpdate.length, 1)
    const [values, options] = rec.shareUpdate[0]
    assert.equal(values.status, 1, '下架置 status=1')
    assert.match(values.linkCheckReason, /同内容冗余去重/)
    assert.match(values.linkCheckReason, /1024B/, '原因应含文件大小指纹')
    assert.match(values.linkCheckReason, /Movie\.2026\.mp4/, '原因应含首文件名指纹')
    assert.equal(values.aiReviewResult.dedupOffline, 'same-content-dedup')
    assert.deepEqual(options.where.id, ['b', 'c'], '首位 a 保留，只下架其余')
    assert.equal(options.where.status, 0, '只下架当前上架中的链接')
  } finally {
    svc.applyGroup = async (g: DedupGroupRow) => {
      rec.applyCalls.push(g)
      return applyResults.shift() ?? 0
    }
  }
})

test('⑥ applyGroup 单条组：无可下架 → 返回 0 且零写库', async () => {
  rec.shareUpdate.length = 0
  svc.applyGroup = origApplyGroup
  try {
    const offline = await contentDedupService.applyGroup(groupOf('quark', 1024, ['only-one']))
    assert.equal(offline, 0)
    assert.equal(rec.shareUpdate.length, 0, '单条组不应触发任何 update')
  } finally {
    svc.applyGroup = async (g: DedupGroupRow) => {
      rec.applyCalls.push(g)
      return applyResults.shift() ?? 0
    }
  }
})

test('⑦ configSchema 契约：dryRun 默认 false', () => {
  const schema = job.getConfigSchema()
  assert.equal(schema.fields.length, 1)
  assert.equal(schema.fields[0].key, 'dryRun')
  assert.equal(schema.fields[0].default, false)
})
