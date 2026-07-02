/**
 * DecorateService 单元测试
 *
 * 覆盖方法：
 * - parseDecorate（私有）：JSON 字符串解析、对象直传、空值/null、非法 JSON 回退
 * - stringifyDecorate（私有）：对象 → JSON、字符串原样、空值 undefined
 * - createCustomPage：stringify decorate、空 decorate 不入库、字段映射
 * - updateCustomPage：部分字段更新、decorate 更新
 * - getCustomPageDetail / getSystemPageDetail：返回字段映射
 * - deleteCustomPage：count > 0 返回 true
 *
 * Mock 策略：
 * 直接 stub customPageRepository / systemPageRepository 单例方法。
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

import { customPageRepository, systemPageRepository } from '@/repository/DecorateRepository'
import { DecorateService } from '@/service/DecorateService'

// ============ Stub 工具 ============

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

function makeCustomPage(overrides: Partial<any> = {}) {
  const plain = {
    id: 'cp-1',
    name: '首页',
    scene: 'home',
    description: 'desc',
    editUser: 'admin',
    version: '1.0.0',
    decorate: null as any,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-02T00:00:00Z'),
    ...overrides,
  }
  return {
    ...plain,
    toJSON: () => ({ ...plain }),
  }
}

function makeSystemPage(overrides: Partial<any> = {}) {
  const plain = {
    id: 'sp-1',
    tenantId: 't-1',
    key: 'home',
    title: '首页',
    tags: 'tag1',
    decorate: null as any,
    origin: 'origin',
    version: '1.0.0',
    createUser: 'admin',
    updateUser: 'admin',
    isDeleted: 0,
    name: 'system-home',
    scene: 'home',
    editUser: 'admin',
    description: 'system desc',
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

describe('DecorateService', () => {

  beforeEach(() => {
    stubSnapshots.length = 0
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ---------- parseDecorate（通过 getSystemPageDetail 间接测试） ----------

  describe('parseDecorate（间接）', () => {

    it('decorate 是合法 JSON 字符串时被解析为对象', async () => {
      stubMethod(systemPageRepository, 'findByKeyAndScene', async () =>
        makeSystemPage({ decorate: JSON.stringify({ a: 1, b: [2, 3] }) })
      )
      const service = new DecorateService()
      const detail = await service.getSystemPageDetail('home', 'home')
      assert.deepEqual(detail!.decorate, { a: 1, b: [2, 3] })
    })

    it('decorate 是对象时直接使用', async () => {
      const obj = { x: 'y' }
      stubMethod(systemPageRepository, 'findByKeyAndScene', async () =>
        makeSystemPage({ decorate: obj as any })
      )
      const service = new DecorateService()
      const detail = await service.getSystemPageDetail('home', 'home')
      assert.deepEqual(detail!.decorate, obj)
    })

    it('decorate 为空（null/空字符串/undefined）时返回 null', async () => {
      stubMethod(systemPageRepository, 'findByKeyAndScene', async () =>
        makeSystemPage({ decorate: null })
      )
      const service = new DecorateService()
      const detail = await service.getSystemPageDetail('home', 'home')
      assert.equal(detail!.decorate, null)
    })

    it('decorate 是非法 JSON 字符串时回退为 null', async () => {
      stubMethod(systemPageRepository, 'findByKeyAndScene', async () =>
        makeSystemPage({ decorate: '{bad json' })
      )
      const service = new DecorateService()
      const detail = await service.getSystemPageDetail('home', 'home')
      assert.equal(detail!.decorate, null)
    })

    it('记录不存在时返回 null', async () => {
      stubMethod(systemPageRepository, 'findByKeyAndScene', async () => null)
      const service = new DecorateService()
      const detail = await service.getSystemPageDetail('home', 'home')
      assert.equal(detail, null)
    })
  })

  // ---------- stringifyDecorate（通过 createCustomPage 间接测试） ----------

  describe('stringifyDecorate（间接）', () => {

    it('decorate 是对象时 JSON 化后入库', async () => {
      let payload: any = null
      stubMethod(customPageRepository, 'create', async (data: any) => {
        payload = data
        return { id: 'cp-new', ...data }
      })

      const service = new DecorateService()
      const res = await service.createCustomPage({
        scene: 'home',
        title: '新页面',
        decorate: { components: [{ type: 'banner' }] },
      })

      assert.equal(res.id, 'cp-new')
      assert.equal(typeof payload.decorate, 'string')
      assert.deepEqual(JSON.parse(payload.decorate), { components: [{ type: 'banner' }] })
    })

    it('decorate 是字符串时原样入库', async () => {
      let payload: any = null
      stubMethod(customPageRepository, 'create', async (data: any) => {
        payload = data
        return { id: 'cp-str', ...data }
      })

      const service = new DecorateService()
      await service.createCustomPage({
        scene: 'home',
        title: '字符串装饰',
        decorate: '{"a":1}',
      })

      assert.equal(payload.decorate, '{"a":1}')
    })

    it('不传 decorate 时不入 decorate 字段', async () => {
      let payload: any = null
      stubMethod(customPageRepository, 'create', async (data: any) => {
        payload = data
        return { id: 'cp-no-deco', ...data }
      })

      const service = new DecorateService()
      await service.createCustomPage({
        scene: 'home',
        title: '无装饰',
      })

      assert.equal(payload.decorate, undefined)
      // 业务字段正确映射：title → name
      assert.equal(payload.name, '无装饰')
      assert.equal(payload.scene, 'home')
    })

    it('description/editUser/version 为空时填 null', async () => {
      let payload: any = null
      stubMethod(customPageRepository, 'create', async (data: any) => {
        payload = data
        return { id: 'cp-x', ...data }
      })

      const service = new DecorateService()
      await service.createCustomPage({
        scene: 'home',
        title: '测试页',
      })

      assert.equal(payload.description, null)
      assert.equal(payload.editUser, null)
      assert.equal(payload.version, null)
    })
  })

  // ---------- updateCustomPage ----------

  describe('updateCustomPage', () => {

    it('只更新 title 时不影响其他字段', async () => {
      let updates: any = null
      stubMethod(customPageRepository, 'update', async (id: string, data: any) => {
        updates = data
        return 1
      })

      const service = new DecorateService()
      const ok = await service.updateCustomPage('cp-1', { title: '新标题' })

      assert.equal(ok, true)
      assert.equal(updates.name, '新标题')
      assert.equal(updates.description, undefined)
      assert.equal(updates.decorate, undefined)
    })

    it('title 为空/falsy 时不更新 name', async () => {
      let updates: any = null
      stubMethod(customPageRepository, 'update', async (id: string, data: any) => {
        updates = data
        return 1
      })

      const service = new DecorateService()
      await service.updateCustomPage('cp-1', { title: '' })

      assert.equal(updates.name, undefined)
    })

    it('description 显式为空字符串时也会被更新（与 title 逻辑不同）', async () => {
      let updates: any = null
      stubMethod(customPageRepository, 'update', async (id: string, data: any) => {
        updates = data
        return 1
      })

      const service = new DecorateService()
      await service.updateCustomPage('cp-1', { description: '' })

      assert.equal(updates.description, '')
    })

    it('decorate 是对象时 stringify 后入库', async () => {
      let updates: any = null
      stubMethod(customPageRepository, 'update', async (id: string, data: any) => {
        updates = data
        return 1
      })

      const service = new DecorateService()
      await service.updateCustomPage('cp-1', { decorate: { v: 2 } })

      assert.equal(typeof updates.decorate, 'string')
      assert.deepEqual(JSON.parse(updates.decorate), { v: 2 })
    })

    it('update 返回 0 时返回 false', async () => {
      stubMethod(customPageRepository, 'update', async () => 0)
      const service = new DecorateService()
      const ok = await service.updateCustomPage('cp-not-exist', { title: 'x' })
      assert.equal(ok, false)
    })
  })

  // ---------- getCustomPageDetail ----------

  describe('getCustomPageDetail', () => {

    it('记录不存在返回 null', async () => {
      stubMethod(customPageRepository, 'findById', async () => null)
      const service = new DecorateService()
      const detail = await service.getCustomPageDetail('cp-x')
      assert.equal(detail, null)
    })

    it('记录存在时正确解析 decorate 为对象', async () => {
      stubMethod(customPageRepository, 'findById', async () =>
        makeCustomPage({ decorate: JSON.stringify({ blocks: [] }) })
      )
      const service = new DecorateService()
      const detail = await service.getCustomPageDetail('cp-1')
      assert.ok(detail)
      assert.equal(detail.id, 'cp-1')
      assert.equal(detail.title, '首页') // title === name
      assert.deepEqual(detail.decorate, { blocks: [] })
    })
  })

  // ---------- getCustomPageList ----------

  describe('getCustomPageList', () => {

    it('分页元数据正确（pages = ceil(total/size)）', async () => {
      const rows = [
        makeCustomPage({ id: 'a', name: 'A', createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-02') }),
        makeCustomPage({ id: 'b', name: 'B', createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-02') }),
      ]
      stubMethod(customPageRepository, 'findByCriteria', async () => ({
        records: rows,
        total: 25,
        current: 2,
        size: 10,
        pages: 3,
      }))

      const service = new DecorateService()
      const res = await service.getCustomPageList({}, 2, 10)

      assert.equal(res.total, 25)
      assert.equal(res.current, 2)
      assert.equal(res.size, 10)
      assert.equal(res.pages, 3) // ceil(25/10)
      assert.equal(res.records.length, 2)
      assert.equal(res.records[0].title, 'A') // title === name
    })
  })

  // ---------- deleteCustomPage ----------

  describe('deleteCustomPage', () => {

    it('删除成功（count > 0）返回 true', async () => {
      stubMethod(customPageRepository, 'deleteById', async () => 1)
      const service = new DecorateService()
      assert.equal(await service.deleteCustomPage('cp-1'), true)
    })

    it('删除失败（count = 0）返回 false', async () => {
      stubMethod(customPageRepository, 'deleteById', async () => 0)
      const service = new DecorateService()
      assert.equal(await service.deleteCustomPage('cp-not-exist'), false)
    })
  })
})