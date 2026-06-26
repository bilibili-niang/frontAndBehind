/**
 * RequestLogRepository 单元测试
 *
 * 覆盖：
 * 1. findByDateRange：startDate / endDate + limit 透传
 * 2. findByFilters：9 个筛选条件（时间范围 / level / method / path / 状态码范围 / ip / userId）
 * 3. countByLevel：group by level + fn('COUNT')
 * 4. cleanOldHalf：分批 1000/批 + 循环
 *
 * Mock 策略（与 SeoProtocolController.test.ts 一致）：
 * - 手写 stubMethod（不引第三方 mock 库）
 * - mock 掉 this.model（Sequelize ModelCtor）的方法
 *
 * 测试运行器：tsx --test
 *
 * @see AGENTS.md §10.1 测试文件统一放 .test/ 目录
 * @see .docs/06-24/request-log-design.md §3 + §7.2
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

// ============ 依赖导入 ============
import { RequestLogRepository, requestLogRepository, Op } from '@/repository/RequestLogRepository'

// ============ Stub 工具 ============

interface StubSnapshot {
  obj: any
  prop: string
  original: any
}

const stubSnapshots: StubSnapshot[] = []

function stubMethod(obj: any, prop: string, fn: (...args: any[]) => any) {
  if (!stubSnapshots.find((s) => s.obj === obj && s.prop === prop)) {
    stubSnapshots.push({ obj, prop, original: obj[prop] })
  }
  obj[prop] = fn
}

function restoreAllStubs() {
  for (const { obj, prop, original } of stubSnapshots.reverse()) {
    if (original === undefined) {
      delete obj[prop]
    } else {
      obj[prop] = original
    }
  }
  stubSnapshots.length = 0
}

// ============ 测试 ============

describe('RequestLogRepository', () => {
  let repo: RequestLogRepository
  let captured: any

  beforeEach(() => {
    repo = new RequestLogRepository()
    captured = {}
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ================================================================
  // 1. findByDateRange
  // ================================================================

  describe('findByDateRange', () => {
    it('1) 调用 model.findAll，where 包含 between + order DESC + limit', async () => {
      stubMethod(repo.model, 'findAll', async (options: any) => {
        captured.options = options
        return [{ id: '1' }, { id: '2' }]
      })

      const start = new Date('2026-06-24T00:00:00.000Z')
      const end = new Date('2026-06-24T23:59:59.000Z')
      const result = await repo.findByDateRange(start, end, 100)

      assert.ok(Array.isArray(result))
      assert.equal(result.length, 2)

      const where = captured.options.where
      assert.ok(where.createdAt, 'where.createdAt 应存在')
      assert.ok(where.createdAt[Op.between], '应使用 Op.between')
      assert.deepEqual(where.createdAt[Op.between], [start, end])

      assert.deepEqual(captured.options.order, [['createdAt', 'DESC']])
      assert.equal(captured.options.limit, 100)
    })

    it('2) 不传 limit 时：findAll options 中不包含 limit', async () => {
      stubMethod(repo.model, 'findAll', async (options: any) => {
        captured.options = options
        return []
      })

      const start = new Date('2026-06-24T00:00:00.000Z')
      const end = new Date('2026-06-24T23:59:59.000Z')
      await repo.findByDateRange(start, end)

      assert.equal(captured.options.limit, undefined, '未传 limit 应不设置 limit')
    })
  })

  // ================================================================
  // 2. findByFilters
  // ================================================================

  describe('findByFilters', () => {
    beforeEach(() => {
      stubMethod(repo.model, 'findAndCountAll', async (options: any) => {
        captured.options = options
        return {
          count: 0,
          rows: []
        }
      })
    })

    it('3) 全字段筛选：9 个条件都正确传入 where', async () => {
      const start = new Date('2026-06-24T00:00:00.000Z')
      const end = new Date('2026-06-24T23:59:59.000Z')

      await repo.findByFilters(
        {
          startDate: start,
          endDate: end,
          level: 'error',
          method: 'POST',
          path: '/api/user',
          statusCodeMin: 400,
          statusCodeMax: 599,
          ip: '127.0.0.1',
          userId: 'admin-123'
        },
        1,
        20
      )

      const where = captured.options.where

      // 时间范围
      assert.ok(where.createdAt[Op.between], '时间范围用 between')
      assert.deepEqual(where.createdAt[Op.between], [start, end])

      // 等级
      assert.equal(where.level, 'error')

      // 方法
      assert.equal(where.method, 'POST')

      // 路径（LIKE 模糊）
      assert.ok(where.path[Op.like], '路径用 LIKE 模糊')
      assert.equal(where.path[Op.like], '%/api/user%')

      // 状态码范围
      assert.ok(where.statusCode, '状态码条件存在')
      assert.equal(where.statusCode[Op.gte], 400)
      assert.equal(where.statusCode[Op.lte], 599)

      // IP
      assert.equal(where.ip, '127.0.0.1')

      // userId
      assert.equal(where.userId, 'admin-123')
    })

    it('4) 只传 startDate（无 endDate）：用 Op.gte', async () => {
      const start = new Date('2026-06-24T00:00:00.000Z')
      await repo.findByFilters({ startDate: start }, 1, 20)

      assert.ok(captured.options.where.createdAt[Op.gte], '单边界用 gte')
      assert.equal(captured.options.where.createdAt[Op.gte], start)
    })

    it('5) 只传 endDate（无 startDate）：用 Op.lte', async () => {
      const end = new Date('2026-06-24T23:59:59.000Z')
      await repo.findByFilters({ endDate: end }, 1, 20)

      assert.ok(captured.options.where.createdAt[Op.lte], '单边界用 lte')
      assert.equal(captured.options.where.createdAt[Op.lte], end)
    })

    it('6) 只传 statusCodeMin：状态码只有 gte 条件', async () => {
      await repo.findByFilters({ statusCodeMin: 500 }, 1, 20)

      assert.equal(captured.options.where.statusCode[Op.gte], 500)
      assert.equal(captured.options.where.statusCode[Op.lte], undefined)
    })

    it('7) 不传任何筛选：where 为空对象（仅 order + limit + offset）', async () => {
      await repo.findByFilters({}, 1, 20)

      assert.deepEqual(captured.options.where, {}, '空筛选时 where 为 {}')
      assert.deepEqual(captured.options.order, [['createdAt', 'DESC']])
      assert.equal(captured.options.limit, 20)
      assert.equal(captured.options.offset, 0, 'offset = (current-1) * size = 0')
    })

    it('8) 分页计算：current=2, size=20 → offset=20', async () => {
      await repo.findByFilters({}, 2, 20)
      assert.equal(captured.options.offset, 20, 'offset = (2-1) * 20 = 20')
    })

    it('9) 返回完整分页结构：records / total / current / size / pages', async () => {
      stubMethod(repo.model, 'findAndCountAll', async () => ({
        count: 1234,
        rows: [{ id: '1' }, { id: '2' }]
      }))

      const result = await repo.findByFilters({}, 1, 20)

      assert.equal(result.total, 1234)
      assert.equal(result.records.length, 2)
      assert.equal(result.current, 1)
      assert.equal(result.size, 20)
      assert.equal(result.pages, 62, 'pages = ceil(1234/20) = 62')
    })

    it('10) 路径为空字符串时：不加 path 条件（防止 SQL 注入）', async () => {
      await repo.findByFilters({ path: '' }, 1, 20)
      assert.equal(captured.options.where.path, undefined, '空字符串不应加 path 条件')
    })
  })

  // ================================================================
  // 3. countByLevel
  // ================================================================

  describe('countByLevel', () => {
    it('11) 调用 model.findAll with group by level + fn COUNT', async () => {
      stubMethod(repo.model, 'findAll', async (options: any) => {
        captured.options = options
        return [
          { level: 'info', count: 100 },
          { level: 'error', count: 5 }
        ] as any
      })

      const start = new Date('2026-06-24T00:00:00.000Z')
      const end = new Date('2026-06-24T23:59:59.000Z')
      const result = await repo.countByLevel(start, end)

      // 验证 findAll options
      const attrs = captured.options.attributes
      assert.equal(attrs[0], 'level', 'attributes[0] = level')
      // attrs[1] 是 [fn('COUNT', col('id')), 'count']，验证是数组
      assert.ok(Array.isArray(attrs[1]), 'attributes[1] 应是 [fn, alias]')
      assert.deepEqual(captured.options.where.createdAt[Op.between], [start, end])
      assert.deepEqual(captured.options.group, ['level'])
      assert.equal(captured.options.raw, true, 'raw: true 返回纯对象')

      // 验证返回结果
      assert.equal(result.length, 2)
      assert.equal(result[0].level, 'info')
      assert.equal(result[0].count, 100)
      assert.equal(result[1].level, 'error')
      assert.equal(result[1].count, 5)
    })

    it('12) 空结果时：返回空数组', async () => {
      stubMethod(repo.model, 'findAll', async () => [])
      const result = await repo.countByLevel(new Date(), new Date())
      assert.deepEqual(result, [])
    })

    it('13) count 字段强制转为 number（Sequelize 可能返回 string）', async () => {
      stubMethod(repo.model, 'findAll', async () => [
        { level: 'info', count: '42' }  // 模拟 Sequelize 返回 string
      ] as any)
      const result = await repo.countByLevel(new Date(), new Date())
      assert.equal(result[0].count, 42, '字符串数字应转为 number')
      assert.equal(typeof result[0].count, 'number')
    })
  })

  // ================================================================
  // 4. cleanOldHalf
  // ================================================================

  describe('cleanOldHalf', () => {
    it('14) 单次删除（< 1000 条）：循环一次即结束', async () => {
      let callCount = 0
      stubMethod(repo.model, 'destroy', async (options: any) => {
        callCount++
        captured.options = options
        return 500  // 小于 BATCH_SIZE=1000
      })

      const midTime = new Date('2026-06-24T12:00:00.000Z')
      const deleted = await repo.cleanOldHalf(midTime)

      assert.equal(deleted, 500)
      assert.equal(callCount, 1, '只调用 1 次 destroy')
      assert.ok(captured.options.where.createdAt[Op.lt], '用 Op.lt 删除 < midTime')
      assert.equal(captured.options.where.createdAt[Op.lt], midTime)
      assert.equal(captured.options.limit, 1000, '每批 1000 条')
    })

    it('15) 多批删除（3 批：1500 + 1500 + 0）：循环 3 次后退出', async () => {
      let callCount = 0
      stubMethod(repo.model, 'destroy', async () => {
        callCount++
        if (callCount <= 2) return 1000  // 前 2 批满
        return 500  // 第 3 批 < 1000，循环结束
      })

      const deleted = await repo.cleanOldHalf(new Date())
      assert.equal(deleted, 2500, '总删除 = 1000 + 1000 + 500')
      assert.equal(callCount, 3, '循环 3 次')
    })

    it('16) 0 条删除：循环 1 次即退出（return 0 < 1000）', async () => {
      let callCount = 0
      stubMethod(repo.model, 'destroy', async () => {
        callCount++
        return 0
      })

      const deleted = await repo.cleanOldHalf(new Date())
      assert.equal(deleted, 0)
      assert.equal(callCount, 1, '0 条时只调 1 次就退出')
    })

    it('17) destroy 抛错：异常向上抛（不静默）', async () => {
      stubMethod(repo.model, 'destroy', async () => {
        throw new Error('DB 断连')
      })

      await assert.rejects(
        () => repo.cleanOldHalf(new Date()),
        /DB 断连/,
        '异常应向上抛'
      )
    })
  })

  // ================================================================
  // 5. 单例导出
  // ================================================================

  describe('单例导出', () => {
    it('18) requestLogRepository 是 RequestLogRepository 实例', () => {
      assert.ok(requestLogRepository instanceof RequestLogRepository)
    })
  })
})
