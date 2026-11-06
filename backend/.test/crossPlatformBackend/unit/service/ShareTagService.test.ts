/**
 * ShareTagService 单元测试（方案 §5 svc 矩阵：标签纯逻辑/聚合与守卫分支）
 *
 * 覆盖：
 *   ① getTypesWithTags：两步查询聚合（存活资源过滤计数、类型→标签树组装、typeName 带出、空计数兜底 0）
 *   ② createType：重名拒绝 / sort 自增（maxSort+1）
 *   ③ createTag：重名拒绝 / 类型不存在 / sort 按 typeId 内自增
 *   ④ updateTag：不存在 / 重名拒绝 / 正常改名
 *   ⑤ deleteTag：不存在 / 内置标签不可删
 *   ⑥ findShareIdsByAllTags：空入参 null / AND 语义聚合 / 存活过滤
 *   ⑦ getTagsForShares：批量映射分组 / 无映射空 Map
 *   ⑧ getShareTags：typeName 映射（未登记类型兜底空串）
 * 手法：ShareTagType/ShareTag/ShareTagMap/Share 模型静态方法就地补丁；零真实写库。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/ShareTagService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import ShareTagType from '../../../../apps/crossPlatformBackend/src/schema/share/ShareTagType'
import ShareTag from '../../../../apps/crossPlatformBackend/src/schema/share/ShareTag'
import ShareTagMap from '../../../../apps/crossPlatformBackend/src/schema/share/ShareTagMap'
import Share from '../../../../apps/crossPlatformBackend/src/schema/share/Share'
import { ShareTagService } from '../../../../apps/crossPlatformBackend/src/service/Share/ShareTagService'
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

test('① getTypesWithTags：存活资源过滤计数 + 类型→标签树组装', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  p.add(ShareTagType as any, 'findAll', async () => [
    { id: 'type-1', name: '资源分类', sort: 1, isBuiltin: true },
    { id: 'type-2', name: '清晰度', sort: 2, isBuiltin: false }
  ])
  p.add(ShareTag as any, 'findAll', async () => [
    { id: 'tag-1', typeId: 'type-1', name: '电影', sort: 1, isBuiltin: true },
    { id: 'tag-2', typeId: 'type-1', name: '剧集', sort: 2, isBuiltin: true },
    { id: 'tag-3', typeId: 'type-2', name: '4K', sort: 1, isBuiltin: false }
  ])
  p.add(ShareTagMap as any, 'findAll', async () => [
    { tagId: 'tag-1', shareId: 's1' },
    { tagId: 'tag-1', shareId: 's2' },
    { tagId: 'tag-2', shareId: 's3' },
    { tagId: 'tag-2', shareId: 'dead' } // 不在存活集合 → 不计数
  ])
  p.add(Share as any, 'findAll', async () => [{ id: 's1' }, { id: 's2' }, { id: 's3' }])
  try {
    const tree = await svc.getTypesWithTags()
    assert.equal(tree.length, 2)
    const t1 = tree[0]
    assert.equal(t1.name, '资源分类')
    assert.deepEqual(
      t1.tags.map((t) => [t.name, t.shareCount]),
      [['电影', 2], ['剧集', 1]],
      '引用数只统计未删除资源'
    )
    assert.equal(t1.tags[0].typeName, '资源分类', '标签带出所属类型名')
    assert.deepEqual(tree[1].tags[0], {
      id: 'tag-3', typeId: 'type-2', typeName: '清晰度', name: '4K', sort: 1, isBuiltin: false, shareCount: 0
    }, '零引用兜底 0')
  } finally {
    p.restore()
  }
})

test('② createType：重名拒绝；sort 取 maxSort+1', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  const created: any[] = []
  p.add(ShareTagType as any, 'findOne', async () => ({ id: 'x', name: '已存在' }))
  p.add(ShareTagType as any, 'max', async () => 5)
  p.add(ShareTagType as any, 'create', async (attrs: any) => {
    created.push(attrs)
    return { id: 't9', ...attrs }
  })
  try {
    await assert.rejects(() => svc.createType('已存在'), /已存在/)
    assert.equal(created.length, 0, '重名分支不得建库')

    // 重开一组补丁模拟不重名
    const p2 = patcher()
    p2.add(ShareTagType as any, 'findOne', async () => null)
    p2.add(ShareTagType as any, 'max', async () => 5)
    p2.add(ShareTagType as any, 'create', async (attrs: any) => {
      created.push(attrs)
      return { id: 't9', ...attrs }
    })
    try {
      const row = await svc.createType('新类型')
      assert.equal((row as any).sort, 6)
      assert.equal(created[0].name, '新类型')
    } finally {
      p2.restore()
    }
  } finally {
    p.restore()
  }
})

test('③ createTag：重名拒绝 / 类型不存在 / sort 按类型内自增', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  p.add(ShareTag as any, 'findOne', async ({ where }: any) =>
    where.name === '重复' ? { id: 'dup' } : null)
  p.add(ShareTag as any, 'max', async () => 2)
  p.add(ShareTagType as any, 'findByPk', async (id: string) => (id === 'type-ok' ? { id } : null))
  p.add(ShareTag as any, 'create', async (attrs: any) => ({ id: 'tag9', ...attrs }))
  try {
    await assert.rejects(() => svc.createTag('type-ok', '重复'), /标签「重复」已存在/)
    await assert.rejects(() => svc.createTag('type-miss', '新名'), /标签类型不存在/)
    const row = (await svc.createTag('type-ok', '新标签', true)) as any
    assert.deepEqual({ ...row, sort: undefined }, { id: 'tag9', typeId: 'type-ok', name: '新标签', isBuiltin: true, sort: undefined })
    assert.equal(row.sort, 3)
  } finally {
    p.restore()
  }
})

test('④ updateTag：不存在 / 他人重名拒绝 / 正常改名', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  let updatedName = ''
  p.add(ShareTag as any, 'findByPk', async (id: string) =>
    id === 'tag-x' ? { id, name: '旧名', isBuiltin: false, update: async (v: any) => { updatedName = v.name } } : null)
  p.add(ShareTag as any, 'findOne', async ({ where }: any) =>
    where.name === '占用名' ? { id: 'other-tag', name: '占用名' } : null)
  try {
    await assert.rejects(() => svc.updateTag('ghost', 'n'), /标签不存在/)
    await assert.rejects(() => svc.updateTag('tag-x', '占用名'), /标签「占用名」已存在/)
    const row = (await svc.updateTag('tag-x', '新名')) as any
    assert.equal(updatedName, '新名')
    assert.equal(row.name, '旧名', 'updateTag 返回的是原实例（内存字段未刷新，契约事实）')
  } finally {
    p.restore()
  }
})

test('⑤ deleteTag：不存在 / 内置标签守卫拒绝', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  p.add(ShareTag as any, 'findByPk', async (id: string) =>
    id === 'builtin' ? { id, name: '电影', isBuiltin: true } : id === 'custom' ? { id, name: '自建', isBuiltin: false } : null)
  try {
    await assert.rejects(() => svc.deleteTag('ghost'), /标签不存在/)
    await assert.rejects(() => svc.deleteTag('builtin'), /内置标签「电影」不可删除/)
    // 非内置走事务删（此处守卫在事务前；事务路径依赖真实 sequelize，不在单测范围）
  } finally {
    p.restore()
  }
})

test('⑥ findShareIdsByAllTags：空入参 null；AND 语义 + 存活过滤', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  p.add(ShareTagMap as any, 'findAll', async () => [
    { shareId: 's1', tagId: 't1' },
    { shareId: 's1', tagId: 't2' },
    { shareId: 's2', tagId: 't1' }, // 只有 1 个标签 → 候选剔除
    { shareId: 's3', tagId: 't1' },
    { shareId: 's3', tagId: 't2' }
  ])
  p.add(Share as any, 'findAll', async ({ where }: any) =>
    (where.id as string[]).filter((id) => id !== 's3').map((id) => ({ id })), 's3 已软删被滤')
  try {
    assert.equal(await svc.findShareIdsByAllTags([]), null, '空标签返回 null（无过滤语义）')
    assert.deepEqual(await svc.findShareIdsByAllTags(['t1', 't2']), ['s1'], 'AND：同时拥有全部标签且未删除')
    assert.deepEqual(await svc.findShareIdsByAllTags(['t1']), ['s1', 's2'], '单标签命中候选集后按存活过滤')
  } finally {
    p.restore()
  }
})

test('⑦ getTagsForShares：批量分组映射；无入参/无映射返回空 Map', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  p.add(ShareTagMap as any, 'findAll', async () => [
    { shareId: 's1', tagId: 't1' },
    { shareId: 's1', tagId: 't2' },
    { shareId: 's2', tagId: 't1' },
    { shareId: 's3', tagId: 't-missing' } // 标签已删 → 跳过
  ])
  p.add(ShareTag as any, 'findAll', async () => [
    { id: 't1', name: '电影' },
    { id: 't2', name: '剧集' }
  ])
  try {
    assert.equal((await svc.getTagsForShares([])).size, 0)
    const map = await svc.getTagsForShares(['s1', 's2', 's3'])
    assert.equal(map.size, 2, 's3 全部映射无效 → 不出现在结果')
    assert.deepEqual(map.get('s1'), [{ id: 't1', name: '电影' }, { id: 't2', name: '剧集' }])
    assert.deepEqual(map.get('s2'), [{ id: 't1', name: '电影' }])
  } finally {
    p.restore()
  }
})

test('⑧ getShareTags：typeName 映射 + 未登记类型兜底空串', async () => {
  const svc = new ShareTagService()
  const p = patcher()
  p.add(ShareTagMap as any, 'findAll', async () => [
    { shareId: 's1', tagId: 't1' },
    { shareId: 's1', tagId: 't2' }
  ])
  p.add(ShareTag as any, 'findAll', async () => [
    { id: 't1', name: '电影', typeId: 'type-1' },
    { id: 't2', name: '杂项', typeId: 'type-miss' }
  ])
  p.add(ShareTagType as any, 'findAll', async () => [{ id: 'type-1', name: '资源分类' }])
  try {
    const tags = await svc.getShareTags('s1')
    assert.deepEqual(tags, [
      { id: 't1', name: '电影', typeId: 'type-1', typeName: '资源分类' },
      { id: 't2', name: '杂项', typeId: 'type-miss', typeName: '' }
    ])
  } finally {
    p.restore()
  }
})
