/**
 * ResumeService 单元测试
 *
 * 覆盖方法：
 * - toPlain（私有，通过 getResumeList/getResumeDetail/create/update 间接覆盖）：
 *   - data 是合法 JSON 字符串 → 解析为对象
 *   - data 已是对象 → 原样返回
 *   - data 为 null/undefined/非对象 → 兜底为 {}
 *   - data 是非法 JSON → 兜底为 {}
 *   - 入参本身为 null → 返回 { id:'', userId:'', data:{} }
 * - create：对象 → JSON 化后入库，调用 toPlain
 * - getResumeList：返回标准分页格式
 * - getResumeDetail：不存在返回 null
 * - update：count=0 返回 null；count>0 时返回最新数据
 * - deleteResume：透传 id+userId
 *
 * Mock 策略：
 * 直接 stub resumeRepository 单例方法。
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

import { resumeRepository } from '@/repository/ResumeRepository'
import { ResumeService } from '@/service/ResumeService'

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

function makeResume(overrides: Partial<any> = {}) {
  const plain = {
    id: 'r-1',
    userId: 'u-1',
    data: '{}' as any,
    title: '默认标题',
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

describe('ResumeService', () => {

  beforeEach(() => {
    stubSnapshots.length = 0
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ---------- toPlain（间接） ----------

  describe('toPlain（间接）— data JSON 解析', () => {

    it('data 是合法 JSON 字符串时被解析', async () => {
      stubMethod(resumeRepository, 'findByIdAndUserId', async () =>
        makeResume({ id: 'r-1', data: '{"skills":["JS","Vue"]}' })
      )
      const service = new ResumeService()
      const detail = await service.getResumeDetail('r-1', 'u-1')
      assert.deepEqual(detail!.data, { skills: ['JS', 'Vue'] })
    })

    it('data 是空字符串时兜底为 {}', async () => {
      stubMethod(resumeRepository, 'findByIdAndUserId', async () =>
        makeResume({ id: 'r-2', data: '' })
      )
      const service = new ResumeService()
      const detail = await service.getResumeDetail('r-2', 'u-1')
      assert.deepEqual(detail!.data, {})
    })

    it('data 是非法 JSON 时兜底为 {}', async () => {
      stubMethod(resumeRepository, 'findByIdAndUserId', async () =>
        makeResume({ id: 'r-3', data: '{not valid' })
      )
      const service = new ResumeService()
      const detail = await service.getResumeDetail('r-3', 'u-1')
      assert.deepEqual(detail!.data, {})
    })

    it('data 是 null 时兜底为 {}', async () => {
      stubMethod(resumeRepository, 'findByIdAndUserId', async () =>
        makeResume({ id: 'r-4', data: null })
      )
      const service = new ResumeService()
      const detail = await service.getResumeDetail('r-4', 'u-1')
      assert.deepEqual(detail!.data, {})
    })

    it('data 已经是对象时原样返回', async () => {
      stubMethod(resumeRepository, 'findByIdAndUserId', async () =>
        makeResume({ id: 'r-5', data: { foo: 'bar' } as any })
      )
      const service = new ResumeService()
      const detail = await service.getResumeDetail('r-5', 'u-1')
      assert.deepEqual(detail!.data, { foo: 'bar' })
    })

    it('详情不存在时返回 null', async () => {
      stubMethod(resumeRepository, 'findByIdAndUserId', async () => null)
      const service = new ResumeService()
      const detail = await service.getResumeDetail('r-missing', 'u-1')
      assert.equal(detail, null)
    })
  })

  // ---------- create ----------

  describe('create', () => {

    it('data 是对象时 stringify 后入库，并返回解析后的 data', async () => {
      let payload: any = null
      stubMethod(resumeRepository, 'create', async (data: any) => {
        payload = data
        return makeResume({ id: 'r-new', data: data.data })
      })

      const service = new ResumeService()
      const res = await service.create({
        userId: 'u-1',
        title: '测试',
        data: { skills: ['JS'] },
      } as any)

      assert.equal(typeof payload.data, 'string')
      assert.deepEqual(JSON.parse(payload.data), { skills: ['JS'] })
      assert.deepEqual(res.data, { skills: ['JS'] })
      assert.equal(res.id, 'r-new')
    })

    it('不传 data 时不 stringify', async () => {
      let payload: any = null
      stubMethod(resumeRepository, 'create', async (data: any) => {
        payload = data
        return makeResume({ id: 'r-no-data', data: undefined })
      })

      const service = new ResumeService()
      await service.create({ userId: 'u-1', title: 'no-data' } as any)

      assert.equal(payload.data, undefined)
    })
  })

  // ---------- getResumeList ----------

  describe('getResumeList', () => {

    it('返回标准分页结构，records 都经过 toPlain', async () => {
      stubMethod(resumeRepository, 'findByUserId', async () => ({
        records: [
          makeResume({ id: 'a', data: '{"k":1}' }),
          makeResume({ id: 'b', data: '{"k":2}' }),
        ],
        total: 2,
        current: 1,
        size: 10,
        pages: 1,
      }))

      const service = new ResumeService()
      const res = await service.getResumeList('u-1', 1, 10)

      assert.equal(res.records.length, 2)
      assert.deepEqual(res.records[0].data, { k: 1 })
      assert.deepEqual(res.records[1].data, { k: 2 })
      assert.equal(res.total, 2)
      assert.equal(res.current, 1)
      assert.equal(res.size, 10)
      assert.equal(res.pages, 1)
    })
  })

  // ---------- update ----------

  describe('update', () => {

    it('data 是对象时 stringify 后入库，count>0 时返回最新数据', async () => {
      let updatePayload: any = null
      stubMethod(resumeRepository, 'updateByIdAndUserId', async (id: string, userId: string, data: any) => {
        updatePayload = data
        return 1
      })
      stubMethod(resumeRepository, 'findByIdAndUserId', async (id: string) =>
        makeResume({ id, data: updatePayload.data, title: updatePayload.title })
      )

      const service = new ResumeService()
      const res = await service.update('r-1', 'u-1', {
        title: '新标题',
        data: { updated: true },
      } as any)

      assert.equal(typeof updatePayload.data, 'string')
      assert.deepEqual(JSON.parse(updatePayload.data), { updated: true })
      assert.ok(res)
      assert.deepEqual(res!.data, { updated: true })
      assert.equal(res!.title, '新标题')
    })

    it('count=0 时返回 null（不查最新数据）', async () => {
      let findCalled = false
      stubMethod(resumeRepository, 'updateByIdAndUserId', async () => 0)
      stubMethod(resumeRepository, 'findByIdAndUserId', async () => {
        findCalled = true
        return null
      })

      const service = new ResumeService()
      const res = await service.update('r-missing', 'u-1', { title: 'x' } as any)
      assert.equal(res, null)
      assert.equal(findCalled, false)
    })

    it('count>0 但 findByIdAndUserId 返回 null 时返回 null', async () => {
      stubMethod(resumeRepository, 'updateByIdAndUserId', async () => 1)
      stubMethod(resumeRepository, 'findByIdAndUserId', async () => null)

      const service = new ResumeService()
      const res = await service.update('r-race', 'u-1', { title: 'x' } as any)
      assert.equal(res, null)
    })
  })

  // ---------- deleteResume ----------

  describe('deleteResume', () => {

    it('透传 id+userId 到 repository.deleteByIdAndUserId', async () => {
      let args: any = null
      stubMethod(resumeRepository, 'deleteByIdAndUserId', async (id: string, userId: string) => {
        args = { id, userId }
        return 1
      })

      const service = new ResumeService()
      const count = await service.deleteResume('r-del', 'u-1')
      assert.deepEqual(args, { id: 'r-del', userId: 'u-1' })
      assert.equal(count, 1)
    })
  })
})