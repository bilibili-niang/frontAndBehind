/**
 * NavigationService 单元测试
 *
 * 覆盖方法：
 * - normalizeTabLabels（私有方法，通过 getActiveNavigation 间接覆盖）：字段归一化
 * - delete：激活态保护、不存在返回
 * - create：config JSON 化、status=1 触发 deactivateOthersByScene
 * - update：config JSON 化、status=1 触发 deactivateOthersByScene
 * - getActiveNavigation：解析 string config + 调用 normalize
 * - getDetail：返回字段映射
 *
 * Mock 策略：
 * 直接 stub navigationRepository 单例 + BaseRepository 继承方法。
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

// 必须先 import 所有被 stub 的模块，再在 afterEach 恢复
import { navigationRepository } from '@/repository/NavigationRepository'
import { NavigationService } from '@/service/NavigationService'

// ============ Stub 工具（不依赖任何第三方库） ============

interface StubSnapshot {
  obj: any
  prop: string
  original: any
}

const stubSnapshots: StubSnapshot[] = []

function stubMethod(obj: any, prop: string, fn: (...args: any[]) => any) {
  if (!stubSnapshots.find(s => s.obj === obj && s.prop === prop)) {
    stubSnapshots.push({ obj, prop, original: obj[prop] })
  }
  obj[prop] = fn
}

function restoreAllStubs() {
  for (const { obj, prop, original } of stubSnapshots) {
    obj[prop] = original
  }
  stubSnapshots.length = 0
}

// ============ Mock 数据构造器 ============

function makeNavigation(overrides: Partial<any> = {}) {
  const plain = {
    id: 'n-1',
    name: '首页底部导航',
    scene: 'home',
    status: 0,
    editUser: 'admin',
    description: 'desc',
    config: null,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-02T00:00:00Z'),
    ...overrides,
  }
  return {
    ...plain,
    toJSON: () => ({ ...plain }),
  }
}

// ============ Tests ============

describe('NavigationService', () => {

  beforeEach(() => {
    stubSnapshots.length = 0
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ---------- normalizeTabLabels（通过 getActiveNavigation 间接测试） ----------

  describe('getActiveNavigation / normalizeTabLabels', () => {

    it('空 config 返回空对象', async () => {
      stubMethod(navigationRepository, 'findActiveByScene', async () => null)
      const service = new NavigationService()
      const res = await service.getActiveNavigation('home')
      assert.deepEqual(res.items, {})
    })

    it('config 是合法 JSON 字符串时解析并规范化', async () => {
      const cfg = {
        list: [
          { text: '首页', activeText: '首页(选中)' },
          { text: '我的' }, // 缺 activeText
          { activeText: '商城' }, // 缺 text
          { other: 'no-text' }, // 两边都缺，原样返回
        ],
      }
      stubMethod(navigationRepository, 'findActiveByScene', async () =>
        makeNavigation({ status: 1, config: JSON.stringify(cfg) })
      )
      const service = new NavigationService()
      const res = await service.getActiveNavigation('home')

      assert.ok(Array.isArray(res.items.list))
      // 两个字段都有 → 保留原样
      assert.equal(res.items.list[0].text, '首页')
      assert.equal(res.items.list[0].activeText, '首页(选中)')

      // 只有 text → activeText 补齐为 text
      assert.equal(res.items.list[1].text, '我的')
      assert.equal(res.items.list[1].activeText, '我的')

      // 只有 activeText → text 补齐为 activeText
      assert.equal(res.items.list[2].text, '商城')
      assert.equal(res.items.list[2].activeText, '商城')

      // 两边都缺 → 原样返回
      assert.deepEqual(res.items.list[3], { other: 'no-text' })
    })

    it('config 是非法 JSON 时回退为空对象', async () => {
      stubMethod(navigationRepository, 'findActiveByScene', async () =>
        makeNavigation({ status: 1, config: '{bad json' })
      )
      const service = new NavigationService()
      const res = await service.getActiveNavigation('home')
      assert.deepEqual(res.items, {})
    })

    it('config 直接是对象（数据库已解析）时直接使用', async () => {
      const cfg = { list: [{ text: 'A' }] }
      stubMethod(navigationRepository, 'findActiveByScene', async () =>
        makeNavigation({ status: 1, config: cfg as any })
      )
      const service = new NavigationService()
      const res = await service.getActiveNavigation('home')
      assert.equal(res.items.list[0].text, 'A')
      assert.equal(res.items.list[0].activeText, 'A')
    })

    it('list 不是数组时直接返回原 config', async () => {
      const cfg = { list: 'not-array', other: 1 }
      stubMethod(navigationRepository, 'findActiveByScene', async () =>
        makeNavigation({ status: 1, config: JSON.stringify(cfg) })
      )
      const service = new NavigationService()
      const res = await service.getActiveNavigation('home')
      assert.deepEqual(res.items, cfg)
    })
  })

  // ---------- delete（激活态保护） ----------

  describe('delete', () => {

    it('记录不存在返回 success:false', async () => {
      stubMethod(navigationRepository, 'findById', async () => null)
      const service = new NavigationService()
      const res = await service.delete('n-not-exist')
      assert.deepEqual(res, { success: false, message: '指定导航不存在' })
    })

    it('status=1（激活中）禁止删除', async () => {
      stubMethod(navigationRepository, 'findById', async () =>
        makeNavigation({ id: 'n-active', status: 1 })
      )
      const service = new NavigationService()
      const res = await service.delete('n-active')
      assert.equal(res.success, false)
      assert.match(res.message, /使用中/)
    })

    it('status=0 且存在 → 调用 deleteById 并返回 success:true', async () => {
      let deletedId: any = null
      stubMethod(navigationRepository, 'findById', async () =>
        makeNavigation({ id: 'n-disabled', status: 0 })
      )
      stubMethod(navigationRepository, 'deleteById', async (id: string) => {
        deletedId = id
        return 1
      })
      const service = new NavigationService()
      const res = await service.delete('n-disabled')
      assert.equal(deletedId, 'n-disabled')
      assert.deepEqual(res, { success: true })
    })

    it('deleteById 返回 0（已被并发删除）也返回失败', async () => {
      stubMethod(navigationRepository, 'findById', async () =>
        makeNavigation({ id: 'n-race', status: 0 })
      )
      stubMethod(navigationRepository, 'deleteById', async () => 0)
      const service = new NavigationService()
      const res = await service.delete('n-race')
      assert.equal(res.success, false)
    })
  })

  // ---------- create ----------

  describe('create', () => {

    it('config 是对象时 JSON.stringify 后入库', async () => {
      let createdPayload: any = null
      stubMethod(navigationRepository, 'create', async (data: any) => {
        createdPayload = data
        return makeNavigation({ id: 'n-new', status: 0, scene: data.scene, config: data.config })
      })
      stubMethod(navigationRepository, 'deactivateOthersByScene', async () => undefined)

      const service = new NavigationService()
      await service.create({
        name: '测试导航',
        scene: 'home',
        status: 0,
        config: { list: [{ text: 'A' }] } as any,
      } as any)

      assert.equal(typeof createdPayload.config, 'string')
      assert.deepEqual(JSON.parse(createdPayload.config), { list: [{ text: 'A' }] })
    })

    it('status=1 且有 scene 时调用 deactivateOthersByScene 去重', async () => {
      let deactivateArgs: any = null
      stubMethod(navigationRepository, 'create', async () =>
        makeNavigation({ id: 'n-active', status: 1, scene: 'home' })
      )
      stubMethod(navigationRepository, 'deactivateOthersByScene', async (scene: string, excludeId: string) => {
        deactivateArgs = { scene, excludeId }
      })

      const service = new NavigationService()
      await service.create({ name: 'A', scene: 'home', status: 1 } as any)

      assert.deepEqual(deactivateArgs, { scene: 'home', excludeId: 'n-active' })
    })

    it('status=0 时不调用 deactivateOthersByScene', async () => {
      let deactivateCalled = false
      stubMethod(navigationRepository, 'create', async () =>
        makeNavigation({ id: 'n-off', status: 0 })
      )
      stubMethod(navigationRepository, 'deactivateOthersByScene', async () => {
        deactivateCalled = true
      })

      const service = new NavigationService()
      await service.create({ name: 'A', scene: 'home', status: 0 } as any)
      assert.equal(deactivateCalled, false)
    })
  })

  // ---------- update ----------

  describe('update', () => {

    it('config 是对象时 JSON.stringify 后再 update', async () => {
      let updatePayload: any = null
      stubMethod(navigationRepository, 'update', async (id: string, data: any) => {
        updatePayload = data
        return 1
      })
      stubMethod(navigationRepository, 'findById', async () =>
        makeNavigation({ id: 'n-1', status: 0, config: 'pre' })
      )
      stubMethod(navigationRepository, 'deactivateOthersByScene', async () => undefined)

      const service = new NavigationService()
      await service.update('n-1', { config: { list: [{ text: 'B' }] } } as any)
      assert.equal(typeof updatePayload.config, 'string')
      assert.deepEqual(JSON.parse(updatePayload.config), { list: [{ text: 'B' }] })
    })

    it('更新后 status=1 触发 deactivateOthersByScene', async () => {
      let deactivateArgs: any = null
      stubMethod(navigationRepository, 'update', async () => 1)
      stubMethod(navigationRepository, 'findById', async () =>
        makeNavigation({ id: 'n-2', status: 1, scene: 'shop' })
      )
      stubMethod(navigationRepository, 'deactivateOthersByScene', async (scene: string, excludeId: string) => {
        deactivateArgs = { scene, excludeId }
      })

      const service = new NavigationService()
      await service.update('n-2', {} as any)
      assert.deepEqual(deactivateArgs, { scene: 'shop', excludeId: 'n-2' })
    })

    it('更新时若 findById 返回 null，使用 data.scene 兜底', async () => {
      let deactivateArgs: any = null
      stubMethod(navigationRepository, 'update', async () => 1)
      stubMethod(navigationRepository, 'findById', async () => null)
      stubMethod(navigationRepository, 'deactivateOthersByScene', async (scene: string, excludeId: string) => {
        deactivateArgs = { scene, excludeId }
      })

      const service = new NavigationService()
      await service.update('n-x', { scene: 'fallback-scene', status: 1 } as any)
      assert.deepEqual(deactivateArgs, { scene: 'fallback-scene', excludeId: 'n-x' })
    })
  })

  // ---------- getDetail ----------

  describe('getDetail', () => {

    it('记录不存在返回 null', async () => {
      stubMethod(navigationRepository, 'findById', async () => null)
      const service = new NavigationService()
      const detail = await service.getDetail('n-not-exist')
      assert.equal(detail, null)
    })

    it('记录存在返回完整字段映射', async () => {
      stubMethod(navigationRepository, 'findById', async () =>
        makeNavigation({
          id: 'n-d1',
          name: '详情导航',
          scene: 'detail',
          status: 1,
          editUser: 'admin',
          description: 'desc',
          config: JSON.stringify({ list: [{ text: 'X' }] }),
        })
      )
      const service = new NavigationService()
      const detail = await service.getDetail('n-d1')
      assert.ok(detail)
      assert.equal(detail.id, 'n-d1')
      assert.equal(detail.name, '详情导航')
      assert.equal(detail.scene, 'detail')
      assert.equal(detail.status, 1)
      assert.equal(detail.editUser, 'admin')
      assert.equal(detail.description, 'desc')
      assert.ok(detail.createTime)
      assert.ok(detail.updateTime)
      assert.ok(detail.config)
      assert.deepEqual((detail.config as any).list, [{ text: 'X' }])
    })
  })
})