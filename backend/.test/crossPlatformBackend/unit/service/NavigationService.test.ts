/**
 * NavigationService 单元测试（方案 §5 svc 矩阵：parseConfig/normalizeTabLabels 纯逻辑 + 参数组装分支）
 *
 * 覆盖：
 *   ① parseConfig：JSON 字符串 / 对象直通 / 空值 → {} / 非法 JSON 兜底 {}
 *   ② normalizeTabLabels：双字段齐全不交换 / 缺 text 补齐 / 缺 activeText 补齐 / 双缺跳过 / 非对象直通
 *   ③ stringifyConfig 三态
 *   ④ getActiveNavigation：config 解析 + 文案规范化 + 内存缓存（同 scene 二次读不回源）
 *   ⑤ create/update：config 对象转 JSON 字符串 + 激活态 deactivateOthersByScene 触发条件
 *   ⑥ delete 状态保护分支（使用中禁删 / 不存在 / 成功）
 *   ⑦ getDetail 脱敏拼装 / getList 行映射与 pages 计算
 * 手法：navigationRepository 单例就地补丁；cacheWrap 走无 Redis 的内存 TTL 兜底（零网络）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/NavigationService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { navigationService, NavigationService } from '../../../../apps/crossPlatformBackend/src/service/NavigationService'
import { navigationRepository } from '../../../../apps/crossPlatformBackend/src/repository/NavigationRepository'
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

/** 私有纯函数访问器 */
const internals = navigationService as any

test('① parseConfig：字符串解析 / 对象直通 / 空值与非法 JSON 兜底空对象', () => {
  assert.deepEqual(internals.parseConfig('{"tabBar":[1]}'), { tabBar: [1] })
  const obj = { list: [] }
  assert.equal(internals.parseConfig(obj), obj, '对象输入原样返回（同一引用）')
  assert.deepEqual(internals.parseConfig(null), {})
  assert.deepEqual(internals.parseConfig(undefined), {})
  assert.deepEqual(internals.parseConfig(''), {})
  assert.deepEqual(internals.parseConfig('{broken json'), {}, 'JSON.parse 失败兜底 {}')
})

test('② normalizeTabLabels：缺字段补齐、双齐全不交换、非对象跳过', () => {
  // 双字段齐全：原样浅拷贝，不交换
  const full = { key: 'a', text: '首页', activeText: '回到首页' }
  const r1 = internals.normalizeTabLabels({ list: [full] })
  assert.deepEqual(r1.list[0], full)
  assert.notEqual(r1.list[0], full, '条目应浅拷贝为新对象（不改入参）')

  // 只有 activeText：补 text
  const r2 = internals.normalizeTabLabels({ list: [{ key: 'b', activeText: '我的' }] })
  assert.deepEqual(r2.list[0], { key: 'b', activeText: '我的', text: '我的' })

  // 只有 text：补 activeText
  const r3 = internals.normalizeTabLabels({ list: [{ key: 'c', text: '首页' }] })
  assert.deepEqual(r3.list[0], { key: 'c', text: '首页', activeText: '首页' })

  // 双缺：原样返回
  const bare = { key: 'd' }
  assert.equal(internals.normalizeTabLabels({ list: [bare] }).list[0], bare)

  // 非 object 条目：原样返回
  assert.equal(internals.normalizeTabLabels({ list: [null, 'x' as unknown as object] }).list[1], 'x')

  // 非 object config：原样返回
  const weird = 'str' as unknown as object
  assert.equal(internals.normalizeTabLabels(weird), weird)
  assert.equal(internals.normalizeTabLabels(null as unknown as object), null)

  // list 缺失：config 其余字段保留
  assert.deepEqual(internals.normalizeTabLabels({ other: 1 }), { other: 1 })
})

test('③ stringifyConfig：对象转字符串 / 字符串原样 / 空值 undefined', () => {
  assert.equal(internals.stringifyConfig({ a: 1 }), '{"a":1}')
  assert.equal(internals.stringifyConfig('already'), 'already')
  assert.equal(internals.stringifyConfig(undefined), undefined)
  assert.equal(internals.stringifyConfig(null), undefined)
})

test('④ getActiveNavigation：解析+规范化，二次读取走内存缓存不回源', async () => {
  const p = patcher()
  let repoCalls = 0
  const row = {
    config: JSON.stringify({ list: [{ key: 'home', text: '首页' }, { key: 'me', activeText: '我的' }] })
  }
  p.add(navigationRepository, 'findActiveByScene', async (scene: string) => {
    assert.ok(scene.startsWith('nav-ut-'), 'scene 必须来自调用方')
    repoCalls++
    return row
  })
  try {
    const scene = `nav-ut-${Date.now()}`
    const first = await navigationService.getActiveNavigation(scene)
    assert.equal(first.items.list[0].activeText, '首页', '缺 activeText 应补齐')
    assert.equal(first.items.list[1].text, '我的', '缺 text 应补齐')
    const second = await navigationService.getActiveNavigation(scene)
    assert.equal(second.items.list[0].text, '首页')
    assert.equal(repoCalls, 1, '60s 内存缓存命中：同一 scene 只回源一次')
  } finally {
    p.restore()
  }
})

test('⑤ getActiveNavigation：无激活行返回空 items', async () => {
  const p = patcher()
  p.add(navigationRepository, 'findActiveByScene', async () => null)
  try {
    const result = await navigationService.getActiveNavigation(`nav-ut-none-${Date.now()}`)
    assert.deepEqual(result, { items: {} })
  } finally {
    p.restore()
  }
})

test('⑥ create：config 对象转字符串；激活态触发 deactivateOthersByScene', async () => {
  const p = patcher()
  const created: any[] = []
  const deactivated: any[] = []
  p.add(navigationRepository, 'create', async (payload: any) => {
    created.push(payload)
    return { id: payload.status === 1 ? 'n1' : 'n2', scene: payload.scene, status: payload.status }
  })
  p.add(navigationRepository, 'deactivateOthersByScene', async (scene: string, excludeId: string) => {
    deactivated.push([scene, excludeId])
  })
  try {
    await navigationService.create({ name: 'n', scene: 'scene-a', status: 1, config: { tabBar: [{ text: 'x' }] } })
    assert.equal(typeof created[0].config, 'string', 'config 对象必须转 JSON 字符串入库')
    assert.deepEqual(deactivated, [['scene-a', 'n1']], 'status=1 激活必须禁用同场景其他行')

    deactivated.length = 0
    created.length = 0
    await navigationService.create({ name: 'n2', scene: 'scene-b', status: 0, config: 'raw' })
    assert.equal(created[0].config, 'raw', '字符串 config 原样透传')
    assert.deepEqual(deactivated, [], 'status=0 不得触发排他禁用')
  } finally {
    p.restore()
  }
})

test('⑦ update：激活判定优先取库内最新行，缺行回退入参', async () => {
  const p = patcher()
  const updated: any[] = []
  const deactivated: any[] = []
  p.add(navigationRepository, 'update', async (id: string, payload: any) => {
    updated.push({ id, payload })
    return 1
  })
  p.add(navigationRepository, 'findById', async () => ({ id: 'n1', scene: 'scene-x', status: 1 }))
  p.add(navigationRepository, 'deactivateOthersByScene', async (scene: string, excludeId: string) => {
    deactivated.push([scene, excludeId])
  })
  try {
    await navigationService.update('n1', { name: 'nn', config: { a: 1 } })
    assert.deepEqual(updated, [{ id: 'n1', payload: { name: 'nn', config: '{"a":1}' } }])
    assert.deepEqual(deactivated, [['scene-x', 'n1']], '库内最新行 status=1 → 按最新 scene 排他')
  } finally {
    p.restore()
  }
})

test('⑧ update：库内无行时回退入参 scene/status 判定激活', async () => {
  const p = patcher()
  const deactivated: any[] = []
  p.add(navigationRepository, 'update', async () => 1)
  p.add(navigationRepository, 'findById', async () => null)
  p.add(navigationRepository, 'deactivateOthersByScene', async (scene: string, excludeId: string) => {
    deactivated.push([scene, excludeId])
  })
  try {
    await navigationService.update('n2', { scene: 'scene-y', status: 1 })
    assert.deepEqual(deactivated, [['scene-y', 'n2']])
    deactivated.length = 0
    await navigationService.update('n3', { scene: 'scene-z', status: 0 })
    assert.deepEqual(deactivated, [], 'status=0 不排他')
  } finally {
    p.restore()
  }
})

test('⑨ delete：不存在 / 使用中禁删 / 删除行数为 0 / 成功四分支', async () => {
  const p = patcher()
  p.add(navigationRepository, 'findById', async (id: string) =>
    id === 'active' ? { id, status: 1 } : id === 'ghost' ? null : { id, status: 0 })
  p.add(navigationRepository, 'deleteById', async (id: string) => (id === 'zero' ? 0 : 1))
  try {
    assert.deepEqual(await navigationService.delete('ghost'), { success: false, message: '指定导航不存在' })
    assert.deepEqual(await navigationService.delete('active'), { success: false, message: '当前导航处于使用中，无法删除，请先禁用' })
    assert.deepEqual(await navigationService.delete('zero'), { success: false, message: '指定导航不存在' })
    assert.deepEqual(await navigationService.delete('ok'), { success: true })
  } finally {
    p.restore()
  }
})

test('⑩ getDetail：不存在的行返回 null；存在则拼装详情并解析 config', async () => {
  const p = patcher()
  p.add(navigationRepository, 'findById', async (id: string) =>
    id === 'n9'
      ? {
          toJSON: () => ({
            id: 'n9', name: '详情', scene: 's9', status: 1, editUser: 'tester',
            description: 'd', createdAt: new Date('2026-11-06T08:00:00+08:00'), updatedAt: new Date('2026-11-06T09:00:00+08:00'),
            config: '{"list":[{"text":"首页"}]}'
          })
        }
      : null)
  try {
    assert.equal(await navigationService.getDetail('ghost'), null)
    const detail = await navigationService.getDetail('n9')
    assert.equal(detail?.name, '详情')
    assert.equal((detail?.config as any).list[0].activeText, undefined, 'getDetail 只解析不规范化')
    assert.ok(/\d{4}-\d{2}-\d{2}/.test(String(detail?.createTime)), 'createTime 为格式化字符串')
    assert.ok(/\d{4}-\d{2}-\d{2}/.test(String(detail?.updateTime)))
  } finally {
    p.restore()
  }
})

test('⑪ getList：行映射 createTime/updateTime + pages 计算', async () => {
  const p = patcher()
  p.add(navigationRepository, 'findByCriteria', async (...args: any[]) => {
    assert.deepEqual(args[1], 1)
    assert.deepEqual(args[2], 10)
    return {
      records: [
        {
          toJSON: () => ({
            id: 'n1', name: 'a', scene: 's', status: 0, editUser: 'e',
            createdAt: new Date('2026-11-06T08:00:00+08:00'), updatedAt: new Date('2026-11-06T09:00:00+08:00')
          })
        }
      ],
      total: 21, current: 1, size: 10
    }
  })
  try {
    const result = await navigationService.getList({ scene: 's' }, 1, 10)
    assert.equal(result.pages, 3, 'ceil(21/10)=3')
    assert.equal(result.total, 21)
    assert.equal(result.records[0].id, 'n1')
    assert.ok(/\d{4}-\d{2}-\d{2}/.test(result.records[0].createTime))
    assert.ok(/\d{4}-\d{2}-\d{2}/.test(result.records[0].updateTime))
  } finally {
    p.restore()
  }
})

test('⑫ NavigationService 类可独立实例化（非单例耦合）', () => {
  const svc = new NavigationService()
  assert.deepEqual((svc as any).parseConfig('{}'), {})
  assert.notEqual(svc, navigationService)
})
