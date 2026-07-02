/**
 * ShopService 单元测试
 *
 * 覆盖方法：
 * - formatLocation（私有，通过 create/update 间接测试）：经纬度归一化
 * - create：未传 code 时自动生成、传 location 时格式化、传 longitude/latitude 时合并成 location
 * - update：格式化 location 后入库
 * - getShopList / deleteShop：直接代理到 Repository
 *
 * Mock 策略：
 * 直接 stub shopRepository 单例方法（包含 BaseRepository 继承的方法）。
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

import { shopRepository } from '@/repository/ShopRepository'
import { ShopService } from '@/service/ShopService'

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

// ============ Tests ============

describe('ShopService', () => {

  beforeEach(() => {
    stubSnapshots.length = 0
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ---------- formatLocation（通过 create 间接测试） ----------

  describe('formatLocation（经 create 间接覆盖）', () => {

    it('location 中 lng/lat 是 number 时转为 string', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-1', ...data }
      })

      const service = new ShopService()
      await service.create({
        name: '门店A',
        location: { lng: 116.123, lat: 39.456 } as any,
      })

      assert.equal(typeof payload.location.lng, 'string')
      assert.equal(typeof payload.location.lat, 'string')
      assert.equal(payload.location.lng, '116.123')
      assert.equal(payload.location.lat, '39.456')
    })

    it('location 中 lng/lat 是 string 时原样保留', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-2', ...data }
      })

      const service = new ShopService()
      await service.create({
        name: '门店B',
        location: { lng: '116.5', lat: '39.5' },
      })

      assert.equal(payload.location.lng, '116.5')
      assert.equal(payload.location.lat, '39.5')
    })

    it('longitude/latitude 字段会合并成 location 字段', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-3', ...data }
      })

      const service = new ShopService()
      await service.create({
        name: '门店C',
        longitude: 121.0,
        latitude: 31.0,
      } as any)

      assert.ok(payload.location, '应该生成 location 字段')
      assert.equal(payload.location.lng, '121')
      assert.equal(payload.location.lat, '31')
      // longitude/latitude 已被删除
      assert.equal(payload.longitude, undefined)
      assert.equal(payload.latitude, undefined)
    })

    it('longitude/latitude 是字符串时也合并', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-4', ...data }
      })

      const service = new ShopService()
      await service.create({
        name: '门店D',
        longitude: '120.5',
        latitude: '30.5',
      } as any)

      assert.equal(payload.location.lng, '120.5')
      assert.equal(payload.location.lat, '30.5')
      assert.equal(payload.longitude, undefined)
      assert.equal(payload.latitude, undefined)
    })

    it('同时传 location 与 longitude/latitude 时优先使用 location', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-5', ...data }
      })

      const service = new ShopService()
      await service.create({
        name: '门店E',
        location: { lng: '100.0', lat: '20.0' },
        longitude: 999 as any,
        latitude: 888 as any,
      } as any)

      assert.equal(payload.location.lng, '100.0')
      assert.equal(payload.location.lat, '20.0')
      // 无论 location 是否存在，longitude/latitude 都会清掉
      assert.equal(payload.longitude, undefined)
      assert.equal(payload.latitude, undefined)
    })

    it('location 中 lng/lat 为 null/undefined 时转为空字符串', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-6', ...data }
      })

      const service = new ShopService()
      await service.create({
        name: '门店F',
        location: { lng: null, lat: undefined } as any,
      })

      assert.equal(payload.location.lng, '')
      assert.equal(payload.location.lat, '')
    })
  })

  // ---------- create 自动生成 code ----------

  describe('create', () => {

    it('未传 code 时自动调用 generateShopCode 生成', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-c1', ...data }
      })

      const service = new ShopService()
      await service.create({ name: '门店G' } as any)

      assert.ok(payload.code, '应该生成 code')
      assert.equal(typeof payload.code, 'string')
    })

    it('已传 code 时不覆盖', async () => {
      let payload: any = null
      stubMethod(shopRepository, 'create', async (data: any) => {
        payload = data
        return { id: 's-c2', ...data }
      })

      const service = new ShopService()
      await service.create({ name: '门店H', code: 'MY-CODE-001' })

      assert.equal(payload.code, 'MY-CODE-001')
    })
  })

  // ---------- update ----------

  describe('update', () => {

    it('格式化 location 后调用 update，再 findById 返回最新数据', async () => {
      let updatePayload: any = null
      stubMethod(shopRepository, 'update', async (id: string, data: any) => {
        updatePayload = data
        return 1
      })
      stubMethod(shopRepository, 'findById', async (id: string) => ({
        id,
        name: '门店I',
        location: updatePayload.location,
        code: 'CODE-I',
      }))

      const service = new ShopService()
      const result = await service.update('s-i', {
        name: '门店I-新',
        location: { lng: 110.1, lat: 20.2 } as any,
      } as any)

      assert.equal(typeof updatePayload.location.lng, 'string')
      assert.equal(updatePayload.location.lat, '20.2')
      assert.equal((result as any).location.lng, '110.1')
    })

    it('update 中经纬度字段也会被合并/清除', async () => {
      let updatePayload: any = null
      stubMethod(shopRepository, 'update', async (id: string, data: any) => {
        updatePayload = data
        return 1
      })
      stubMethod(shopRepository, 'findById', async (id: string) => ({ id, ...updatePayload }))

      const service = new ShopService()
      await service.update('s-j', {
        name: '门店J',
        longitude: 111.5,
        latitude: 22.5,
      } as any)

      assert.equal(updatePayload.location.lng, '111.5')
      assert.equal(updatePayload.location.lat, '22.5')
      assert.equal(updatePayload.longitude, undefined)
      assert.equal(updatePayload.latitude, undefined)
    })
  })

  // ---------- getShopList / deleteShop ----------

  describe('getShopList & deleteShop', () => {

    it('getShopList 透传 current/size 到 repository.paginate', async () => {
      let paginateArgs: any = null
      stubMethod(shopRepository, 'paginate', async (opts: any) => {
        paginateArgs = opts
        return { records: [], total: 0, current: opts.current, size: opts.size, pages: 0 }
      })

      const service = new ShopService()
      await service.getShopList(2, 20)

      assert.deepEqual(paginateArgs, { current: 2, size: 20 })
    })

    it('deleteShop 透传 id 到 repository.deleteById', async () => {
      let deleteId: any = null
      stubMethod(shopRepository, 'deleteById', async (id: string) => {
        deleteId = id
        return 1
      })

      const service = new ShopService()
      const count = await service.deleteShop('s-del')

      assert.equal(deleteId, 's-del')
      assert.equal(count, 1)
    })
  })
})