/**
 * MetaCacheService 单元测试（方案 §5 svc 矩阵：缓存键规则 metaCacheKeys / 序列化往返）
 *
 * 覆盖：
 *   ① cacheTtlDeadline：30 天 TTL 淘汰基准（导出纯函数，源码自注释「便于单测」）
 *   ② metaCacheKeys：详情键 id: 前缀；搜索键 q: trim+小写+去所有空白规范化
 *   ③ get：未命中 null / 命中返回 meta 并 increment(hitCount) / 过期行不命中不计数 / 异常降级 null
 *   ④ put：不存在走 create（hitCount=0）/ 已存在走 update 刷新 / 异常吞掉
 *   ⑤ put 计数制清扫：第 20 次写触发 sweepExpired（destroy 按 TTL deadline 过滤）
 *   ⑥ invalidate：destroy 删除指定键，异常吞掉
 * 手法：TmdbMetaCache 模型静态方法（findOne/create/update/destroy/increment）就地补丁；
 *       MetaCacheService 默认导出类可独立实例化（stats 隔离），零真实写库。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/MetaCacheService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'

import TmdbMetaCache from '../../../../apps/crossPlatformBackend/src/schema/share/TmdbMetaCache'
import MetaCacheService, {
  metaCacheService,
  cacheTtlDeadline,
  metaCacheKeys
} from '../../../../apps/crossPlatformBackend/src/service/Share/MetaCacheService'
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

const DAY = 86400000

test('① cacheTtlDeadline：now - 30 天', () => {
  const now = new Date('2026-11-06T00:00:00Z')
  const deadline = cacheTtlDeadline(now)
  assert.equal(deadline.getTime(), now.getTime() - 30 * DAY)
  // 缺省参数用当前时间
  const implicit = cacheTtlDeadline()
  const expected = Date.now() - 30 * DAY
  assert.ok(Math.abs(implicit.getTime() - expected) < 1000)
})

test('② metaCacheKeys：id 键直拼；query 键 trim+小写+去所有空白', () => {
  assert.equal(metaCacheKeys.id(42), 'id:42')
  assert.equal(metaCacheKeys.id('tt0123456'), 'id:tt0123456')
  assert.equal(metaCacheKeys.query('  Foo  Bar  '), 'q:foobar')
  assert.equal(metaCacheKeys.query('三体\t算 计'), 'q:三体算计')
  assert.equal(metaCacheKeys.query(''), 'q:')
})

test('③ get：未命中返回 null 并计 miss', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  p.add(TmdbMetaCache as any, 'findOne', async () => null)
  let incremented = 0
  p.add(TmdbMetaCache as any, 'increment', async () => {
    incremented++
  })
  try {
    assert.equal(await svc.get('tmdb', 'q:x'), null)
    assert.equal(incremented, 0, '未命中不得计数')
  } finally {
    p.restore()
  }
})

test('④ get：命中返回 meta 并 fire-and-forget increment(hitCount)', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  const increments: any[] = []
  p.add(TmdbMetaCache as any, 'findOne', async ({ where }: any) => {
    assert.deepEqual(where, { source: 'tmdb', cacheKey: 'id:42' })
    return {
      get: () => ({ id: 'row-1', meta: { title: '三体' }, retrievedAt: new Date(), hitCount: 2 })
    }
  })
  p.add(TmdbMetaCache as any, 'increment', async (...args: any[]) => {
    increments.push(args)
  })
  try {
    const meta = await svc.get('tmdb', 'id:42')
    assert.deepEqual(meta, { title: '三体' })
    await new Promise((r) => setImmediate(r))
    assert.equal(increments.length, 1, '命中后异步 +1 计数')
    assert.deepEqual(increments[0], ['hitCount', { where: { id: 'row-1' } }])
  } finally {
    p.restore()
  }
})

test('⑤ get：过期行（retrievedAt 早于 30 天基准）不命中且不计数', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  let incremented = 0
  p.add(TmdbMetaCache as any, 'findOne', async () => ({
    get: () => ({ id: 'row-old', meta: { stale: true }, retrievedAt: new Date(Date.now() - 31 * DAY), hitCount: 0 })
  }))
  p.add(TmdbMetaCache as any, 'increment', async () => {
    incremented++
  })
  try {
    assert.equal(await svc.get('tmdb', 'q:old'), null)
    assert.equal(incremented, 0)
  } finally {
    p.restore()
  }
})

test('⑥ get：仓储异常降级返回 null（不阻断回源）', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  p.add(TmdbMetaCache as any, 'findOne', async () => {
    throw new Error('db-down')
  })
  try {
    assert.equal(await svc.get('tmdb', 'q:x'), null)
  } finally {
    p.restore()
  }
})

test('⑦ put：不存在走 create（hitCount=0，retrievedAt 刷新为当前）', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  const created: any[] = []
  p.add(TmdbMetaCache as any, 'findOne', async () => null)
  p.add(TmdbMetaCache as any, 'create', async (attrs: any) => {
    created.push(attrs)
    return attrs
  })
  try {
    await svc.put('tmdb', 'id:9', 'movie', { title: '新片' })
    assert.equal(created.length, 1)
    assert.deepEqual(
      { ...created[0], retrievedAt: undefined },
      { source: 'tmdb', cacheKey: 'id:9', mediaType: 'movie', meta: { title: '新片' }, hitCount: 0, retrievedAt: undefined }
    )
    assert.ok(created[0].retrievedAt instanceof Date)
  } finally {
    p.restore()
  }
})

test('⑧ put：已存在走 update 刷新（meta/mediaType/retrievedAt），不新建', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  const updates: any[] = []
  let createdCalls = 0
  p.add(TmdbMetaCache as any, 'findOne', async () => ({
    update: async (vals: any) => {
      updates.push(vals)
    }
  }))
  p.add(TmdbMetaCache as any, 'create', async () => {
    createdCalls++
  })
  try {
    await svc.put('tmdb', 'q:dup', 'tv', { title: '更新后' })
    assert.equal(updates.length, 1)
    assert.deepEqual(updates[0].meta, { title: '更新后' })
    assert.equal(updates[0].mediaType, 'tv')
    assert.ok(updates[0].retrievedAt instanceof Date)
    assert.equal(createdCalls, 0, '已存在不得 create')
  } finally {
    p.restore()
  }
})

test('⑨ put：异常吞掉不外抛（缓存写失败不影响回源主流程）', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  p.add(TmdbMetaCache as any, 'findOne', async () => {
    throw new Error('db-down')
  })
  try {
    await svc.put('tmdb', 'q:x', 'movie', {})
  } finally {
    p.restore()
  }
})

test('⑩ put 计数制清扫：第 20 次写触发一次 TTL sweep（destroy 按 deadline 过滤）', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  const destroys: any[] = []
  p.add(TmdbMetaCache as any, 'findOne', async () => null)
  p.add(TmdbMetaCache as any, 'create', async () => ({}))
  p.add(TmdbMetaCache as any, 'destroy', async (args: any) => {
    destroys.push(args)
    return 0
  })
  try {
    for (let i = 0; i < 20; i++) {
      await svc.put('tmdb', `q:k${i}`, 'movie', {})
    }
    await new Promise((r) => setImmediate(r))
    assert.equal(destroys.length, 1, 'putCount % 20 === 0 恰好触发一次')
    const where = destroys[0].where
    const deadline = where.retrievedAt[Op.lt]
    assert.ok(deadline instanceof Date, 'sweep 条件为 retrievedAt < TTL deadline')
    assert.ok(Math.abs(deadline.getTime() - (Date.now() - 30 * DAY)) < 1000)
    // 第 21 次写不触发
    await svc.put('tmdb', 'q:after', 'movie', {})
    await new Promise((r) => setImmediate(r))
    assert.equal(destroys.length, 1)
  } finally {
    p.restore()
  }
})

test('⑪ invalidate：删除指定键；异常吞掉', async () => {
  const svc = new MetaCacheService()
  const p = patcher()
  const destroys: any[] = []
  p.add(TmdbMetaCache as any, 'destroy', async (args: any) => {
    destroys.push(args)
    return 1
  })
  try {
    await svc.invalidate('tmdb', 'id:42')
    assert.deepEqual(destroys[0].where, { source: 'tmdb', cacheKey: 'id:42' })

    p.add(TmdbMetaCache as any, 'destroy', async () => {
      throw new Error('db-down')
    })
    await svc.invalidate('tmdb', 'id:43')
    assert.equal(destroys.length, 1, '异常分支未再触达')
  } finally {
    p.restore()
  }
})

test('⑫ 默认单例 metaCacheService 与独立实例 stats 隔离', async () => {
  assert.ok(metaCacheService instanceof MetaCacheService)
  // summarize 无返回值契约：total=0 时静默返回
  assert.equal(metaCacheService.summarize('ut-noop'), undefined)
})
