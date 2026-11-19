/**
 * BlogExtendService 单元测试（方案 §5 svc 矩阵：博客公开读扩展纯逻辑/状态流转）
 *
 * 覆盖：
 *   ① attachTags 空入参零查询（短路返回空 Map）
 *   ② createTag 校验分支（空白 / 超长 → BusinessError 400）
 *   ③ createTag 幂等：命中软删行恢复（restore）、命中活行直接返回、新名建库
 *   ④ detailEnhanced 文章不存在 404
 *   ⑤ detailEnhanced 阅读防刷：同 uid 6h 窗口首次自增、窗口内二次不自增（readCount 回填正确）
 *   ⑥ detailEnhanced 登录态回填 isLiked/isFavorited（BlogUserAction 计数分支）
 * 手法：BlogTag/BlogArticle/BlogUserAction 模型静态方法 + BlogRepository 实例方法就地补丁
 *（2026-11-19 原生 SQL 治理后 attachTags 等下沉 BlogRepository，mock 面随之迁移；零真实写库）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/BlogExtendService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import BlogArticle from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogArticle'
import BlogTag from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogTag'
import BlogUserAction from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogUserAction'
import BlogRepository from '../../../../apps/crossPlatformBackend/src/repository/BlogRepository'
import { blogExtendService } from '../../../../apps/crossPlatformBackend/src/service/Blog/BlogExtendService'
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

function fakeRow(plain: Record<string, unknown>) {
  return { get: () => plain }
}

test('① attachTags 空入参透传仓储并返回空 Map（短路保证在 BlogRepository）', async () => {
  const p = patcher()
  p.add(BlogRepository.prototype as any, 'attachTags', async (ids: string[]) => {
    assert.deepEqual(ids, [], '空数组必须原样透传')
    return new Map()
  })
  try {
    const map = await blogExtendService.attachTags([])
    assert.ok(map instanceof Map)
    assert.equal(map.size, 0)
  } finally {
    p.restore()
  }
})

test('② attachTags 按行聚合为 articleId → tags Map', async () => {
  const p = patcher()
  p.add(BlogRepository.prototype as any, 'attachTags', async (ids: string[]) => {
    assert.deepEqual(ids, ['a1', 'a2'])
    return new Map([
      ['a1', [{ id: 't1', name: '前端' }, { id: 't2', name: '后端' }]],
      ['a2', [{ id: 't3', name: '随笔' }]]
    ])
  })
  try {
    const map = await blogExtendService.attachTags(['a1', 'a2'])
    assert.equal(map.size, 2)
    assert.deepEqual(map.get('a1'), [{ id: 't1', name: '前端' }, { id: 't2', name: '后端' }])
    assert.deepEqual(map.get('a2'), [{ id: 't3', name: '随笔' }])
  } finally {
    p.restore()
  }
})

test('③ createTag 校验分支：空白 / 超长 30 字拒绝', async () => {
  const p = patcher()
  p.add(BlogTag as any, 'findOne', async () => {
    throw new Error('校验失败不应查库')
  })
  try {
    await assert.rejects(
      () => blogExtendService.createTag('   '),
      (err: any) => {
        assert.ok(err instanceof BusinessError)
        assert.equal(err.code, 400)
        assert.match(err.message, /标签名需 1~30 字/)
        return true
      }
    )
    await assert.rejects(() => blogExtendService.createTag('x'.repeat(31)), /标签名需 1~30 字/)
  } finally {
    p.restore()
  }
})

test('④ createTag 幂等：软删行恢复、活行直接返回、新名建库', async () => {
  const p = patcher()
  let restored = 0
  let created = 0
  let findOneCalls = 0
  const rows = [
    { id: 't-del', name: '重复标签', deletedAt: new Date(), restore: async () => { restored++ } },
    { id: 't-live', name: '活标签', deletedAt: null, restore: async () => { restored += 100 } }
  ]
  p.add(BlogTag as any, 'findOne', async () => rows[findOneCalls++])
  p.add(BlogTag as any, 'create', async (attrs: any) => {
    created++
    assert.equal(attrs.name, '全新标签')
    return { id: 't-new', name: attrs.name }
  })
  try {
    const r1 = await blogExtendService.createTag('重复标签')
    assert.deepEqual(r1, { id: 't-del', name: '重复标签' })
    assert.equal(restored, 1, '软删行必须 restore 恢复')

    const r2 = await blogExtendService.createTag('活标签')
    assert.deepEqual(r2, { id: 't-live', name: '活标签' })
    assert.equal(restored, 1, '活行不得误恢复')

    const r3 = await blogExtendService.createTag('全新标签')
    assert.deepEqual(r3, { id: 't-new', name: '全新标签' })
    assert.equal(created, 1)
  } finally {
    p.restore()
  }
})

test('⑤ detailEnhanced 文章不存在抛 404', async () => {
  const p = patcher()
  p.add(BlogArticle as any, 'findOne', async () => null)
  try {
    await assert.rejects(
      () => blogExtendService.detailEnhanced('ghost'),
      (err: any) => {
        assert.ok(err instanceof BusinessError)
        assert.equal(err.code, 404)
        return true
      }
    )
  } finally {
    p.restore()
  }
})

test('⑥ detailEnhanced 阅读防刷：窗口内同 uid 只 +1，readCount 回填正确', async () => {
  const p = patcher()
  const increments: any[] = []
  p.add(BlogArticle as any, 'findOne', async () => fakeRow({ id: 'a-r1', title: 't', readCount: 5, category: 'dev' }))
  p.add(BlogArticle as any, 'increment', async (...args: any[]) => {
    increments.push(args)
  })
  p.add(BlogRepository.prototype as any, 'attachTags', async () => new Map())
  try {
    const anon = `anon-${Date.now()}`
    const first = await blogExtendService.detailEnhanced('a-r1', undefined, anon)
    assert.equal(first.readCount, 6, '首次阅读 +1 回填')
    assert.equal(increments.length, 1)
    const second = await blogExtendService.detailEnhanced('a-r1', undefined, anon)
    assert.equal(second.readCount, 5, '6h 窗口内同 uid 二次阅读不自增')
    assert.equal(increments.length, 1)
  } finally {
    p.restore()
  }
})

test('⑦ detailEnhanced 登录态回填 isLiked/isFavorited', async () => {
  const p = patcher()
  const countArgs: any[] = []
  p.add(BlogArticle as any, 'findOne', async () => fakeRow({ id: 'a-r2', title: 't2', readCount: 0, category: '' }))
  p.add(BlogArticle as any, 'increment', async () => {})
  p.add(BlogUserAction as any, 'count', async (args: any) => {
    countArgs.push(args.where)
    return args.where.actionType === 1 ? 2 : 0
  })
  p.add(BlogRepository.prototype as any, 'attachTags', async () =>
    new Map([['a-r2', [{ id: 't1', name: '前端' }]]])
  )
  try {
    const result = await blogExtendService.detailEnhanced('a-r2', 'viewer-1', undefined)
    assert.equal(result.isLiked, true, '点赞记录存在 → true')
    assert.equal(result.isFavorited, false, '收藏记录不存在 → false')
    assert.equal(result.readCount, 1, '登录态首读也自增')
    assert.equal(result.tags.length, 1)
    assert.deepEqual(
      countArgs.filter((w) => w.actionType === 1)[0],
      { userId: 'viewer-1', actionType: 1, targetType: 1, targetId: 'a-r2' }
    )
  } finally {
    p.restore()
  }
})
