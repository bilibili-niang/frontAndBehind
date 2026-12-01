/**
 * integration：ShareService.resolveWorkKeyByKey（:key 多轨 → 影片键，旧收藏 URL 兼容）
 *
 * 覆盖（.docs/11-27/条目组键碰撞修复剩余任务.md 任务 3）：
 *   ① 旧 3 段 workKey `e:tmdb:1402` → legacy 探测映射到新 `e:tmdb:tv:1402`（迁移后旧行已不存在）
 *   ② 旧 4 段完整组键 `e:tmdb:1402:1` → 剥季段 → legacy 探测 → 新影片键
 *   ③ 新 4 段 workKey `e:tmdb:tv:1402` → probeAsWorkKey 直接命中
 *   ④ 不存在的 `e:tmdb:999999999` → null（防 0924 超短前缀脏匹配回归）
 *   ⑤ 32hex 条目 id → findItemById → 其 groupKey 的影片键
 *
 * 手法：withTransaction 事务回滚隔离（admin_project_test，绝不碰生产库）——种子行只在事务内可见，
 * 每用例独立事务、结束即回滚，零残留；resolveWorkKeyByKey 是 private 方法，测试侧经 any 直调。
 * 分层偏差说明：原任务清单建议放 unit/，但该方法的语义就是 DB 前缀探测（unit 层零 DB 红线），
 * 故按基建分层落 integration/。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/integration/share-service-resolve-work-key.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'
import { getSeq, withTransaction } from '../helpers/db'

/* eslint-disable @typescript-eslint/no-explicit-any */
let shareService: any
let ShareItem: any
/* eslint-enable @typescript-eslint/no-explicit-any */

before(async () => {
  // getSeq() = ensureTestEnv：先强制 DATABASE_NAME=admin_project_test 再动态 import src（时序红线）
  await getSeq()
  const svc = await import('../../../apps/crossPlatformBackend/src/service/Share/ShareService')
  shareService = svc.shareService
  const itemMod = await import('../../../apps/crossPlatformBackend/src/schema/share/ShareItem')
  ShareItem = itemMod.default
})

after(async () => {
  try {
    const log4js = await import('log4js')
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** 按 LIKE 模式清残留（事务内执行，随回滚撤销；保证 uk 与探测结果不受历史数据干扰） */
async function purge(patterns: string[], ids: string[] = []): Promise<void> {
  for (const p of patterns) {
    await ShareItem.destroy({ where: { groupKey: { [Op.like]: p } } })
  }
  if (ids.length) {
    await ShareItem.destroy({ where: { id: { [Op.in]: ids } } })
  }
}

/** 造种子条目（字段全走模型默认，只覆写语义必需项） */
async function seedItem(o: Record<string, unknown>) {
  return ShareItem.create({
    title: '种子条目',
    kind: 'tv',
    seasonNumber: 0,
    externalSource: 'tmdb',
    externalId: '',
    matchStatus: 'pending',
    status: 0,
    ...o
  })
}

const resolve = (key: string): Promise<string | null> => shareService.resolveWorkKeyByKey(key)

test('① 旧 3 段 workKey e:tmdb:1402 → legacy 探测映射到新影片键', async () => {
  await withTransaction(async () => {
    // 迁移后终态：只有新格式子季行，无 e:tmdb:1402:* 旧格式行
    await purge(['e:tmdb:1402:%', 'e:tmdb:%:1402:%'])
    await seedItem({ groupKey: 'e:tmdb:tv:1402:1', title: '行尸走肉 第 1 季', kind: 'tv', externalId: '1402', seasonNumber: 1 })

    assert.equal(await resolve('e:tmdb:1402'), 'e:tmdb:tv:1402')
  })
})

test('② 旧 4 段完整组键 e:tmdb:1402:1 → 剥季段后走 legacy 探测', async () => {
  await withTransaction(async () => {
    await purge(['e:tmdb:1402:%', 'e:tmdb:%:1402:%'])
    await seedItem({ groupKey: 'e:tmdb:tv:1402:1', title: '行尸走肉 第 1 季', kind: 'tv', externalId: '1402', seasonNumber: 1 })

    assert.equal(await resolve('e:tmdb:1402:1'), 'e:tmdb:tv:1402')
  })
})

test('③ 新 4 段 workKey e:tmdb:tv:1402 → probeAsWorkKey 直接命中', async () => {
  await withTransaction(async () => {
    await purge(['e:tmdb:tv:1402:%'])
    await seedItem({ groupKey: 'e:tmdb:tv:1402:1', title: '行尸走肉 第 1 季', kind: 'tv', externalId: '1402', seasonNumber: 1 })

    assert.equal(await resolve('e:tmdb:tv:1402'), 'e:tmdb:tv:1402')
  })
})

test('④ 不存在的 e:tmdb:999999999 → null（防 0924 超短前缀脏匹配回归）', async () => {
  await withTransaction(async () => {
    await purge(['e:tmdb:999999999:%', 'e:tmdb:%:999999999:%'])
    // 反证数据：库里有正常 tmdb 条目，也绝不允许被超短前缀 e:tmdb 误匹配
    await seedItem({ groupKey: 'e:tmdb:movie:1402:0', title: '当幸福来敲门', kind: 'movie', externalId: '1402', seasonNumber: 0 })

    assert.equal(await resolve('e:tmdb:999999999'), null)
  })
})

test('⑤ 32hex 条目 id → findItemById → 其 groupKey 影片键', async () => {
  await withTransaction(async () => {
    const id = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
    await purge([], [id])
    await seedItem({ id, groupKey: 'e:tmdb:movie:777:0', title: '测试影片', kind: 'movie', externalSource: 'tmdb', externalId: '777', seasonNumber: 0 })

    assert.equal(await resolve(id), 'e:tmdb:movie:777')
  })
})
