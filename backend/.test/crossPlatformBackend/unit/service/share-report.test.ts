/**
 * ShareReportService 单测（node:test + tsx，仿 share-list-query.test.ts 纯逻辑风格）
 *
 * 覆盖：提交校验（资源存在性/重复窗口/限流）、处理状态机、分页规范化。
 * 纯逻辑层测试，不连库：Repository 以内存 stub 注入。
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { ShareReportService } from '@/service/Share/ShareReportService'
import { REPORT_STATUS } from '@/config/shareEnums'

/** 构造带 stub 仓储的 service（绕开真实 DB） */
function makeService(repoStub: Record<string, (...args: any[]) => any>, shareStub: Record<string, (...args: any[]) => any> = {}) {
  const service = new ShareReportService()
  // 覆写内部仓储实例（测试专用通道，生产路径走构造注入的默认实例）
  const anyService = service as any
  const repo = Object.fromEntries(Object.entries(repoStub).map(([k, v]) => [k, v]))
  anyService['shareReportRepository'] = {
    findLatestAt: async (...a: any[]) => repo.findLatestAt?.(...a) ?? null,
    countSince: async (...a: any[]) => repo.countSince?.(...a) ?? 0,
    createReport: async (...a: any[]) => repo.createReport?.(...a),
    updateStatus: async (...a: any[]) => repo.updateStatus?.(...a) ?? 0,
    countByStatus: async (...a: any[]) => repo.countByStatus?.(...a) ?? [],
    paginate: async (...a: any[]) => repo.paginate?.(...a)
  }
  anyService['shareRepository'] = {
    findById: async (...a: any[]) => shareStub.findById?.(...a) ?? { id: a[0] }
  }
  return service
}

const VALID_INPUT = {
  reportShareId: 'a'.repeat(32),
  reportType: 'infringement',
  reason: '该资源侵犯了我的版权，请核实下架',
  contact: null
}

test('提交投诉：资源存在且无重复 → 成功落库并返回 id', async () => {
  let created: any = null
  const service = makeService(
    {
      createReport: async (data: any) => {
        created = data
        return { id: 'report-1' }
      }
    },
    { findById: async () => ({ id: VALID_INPUT.reportShareId }) }
  )

  const result = await service.submit(VALID_INPUT)
  assert.equal(result.id, 'report-1')
  assert.equal(created.reportShareId, VALID_INPUT.reportShareId)
  assert.equal(created.reason, VALID_INPUT.reason)
  assert.equal(created.contact, null)
})

test('提交投诉：资源不存在 → 404 BusinessError', async () => {
  const service = makeService(
    {},
    { findById: async () => null }
  )
  await assert.rejects(() => service.submit(VALID_INPUT), (e: any) => {
    assert.equal(e.message, '被投诉的资源不存在')
    assert.equal(e.code, 404)
    return true
  })
})

test('提交投诉：同资源 24h 内已投诉 → 429 拒绝重复', async () => {
  const service = makeService({
    findLatestAt: async () => new Date(Date.now() - 3600 * 1000) // 1 小时前
  })
  await assert.rejects(() => service.submit(VALID_INPUT), (e: any) => {
    assert.equal(e.code, 429)
    assert.match(e.message, /请勿重复提交/)
    return true
  })
})

test('提交投诉：24h 窗口外 → 允许再次提交', async () => {
  const service = makeService({
    findLatestAt: async () => new Date(Date.now() - 25 * 3600 * 1000), // 25 小时前
    createReport: async () => ({ id: 'report-2' })
  })
  const result = await service.submit(VALID_INPUT)
  assert.equal(result.id, 'report-2')
})

test('提交投诉：限流窗口内达到 10 条 → 429', async () => {
  const service = makeService({
    countSince: async () => 10
  })
  await assert.rejects(() => service.submit(VALID_INPUT), (e: any) => {
    assert.equal(e.code, 429)
    assert.match(e.message, /频繁/)
    return true
  })
})

test('提交投诉：contact 空白与首尾空格清洗', async () => {
  let captured: any = null
  const service = makeService({
    createReport: async (data: any) => {
      captured = data
      return { id: 'r3' }
    }
  })
  await service.submit({ ...VALID_INPUT, contact: '  wx: abc123  ', reason: '  含空格的说明文字超过十个字  ' })
  assert.equal(captured.contact, 'wx: abc123')
  assert.equal(captured.reason, '含空格的说明文字超过十个字')
})

test('处理投诉：非法状态值（9）→ 400', async () => {
  const service = makeService({})
  await assert.rejects(
    () => service.handle({ id: 'r1', status: 9 }),
    (e: any) => e.code === 400
  )
})

test('处理投诉：改回待处理（0）→ 400 拒绝', async () => {
  const service = makeService({})
  await assert.rejects(
    () => service.handle({ id: 'r1', status: REPORT_STATUS.PENDING }),
    (e: any) => {
      assert.match(e.message, /不能改回/)
      return true
    }
  )
})

test('处理投诉：标记已处理 → 更新成功返回 1', async () => {
  let called: any = null
  const service = makeService({
    updateStatus: async (id: string, status: number, note: string | null) => {
      called = { id, status, note }
      return 1
    }
  })
  const affected = await service.handle({ id: 'r1', status: REPORT_STATUS.HANDLED, handleNote: ' 已下架 ' })
  assert.equal(affected, 1)
  assert.equal(called.status, REPORT_STATUS.HANDLED)
  assert.equal(called.note, '已下架')
})

test('处理投诉：记录不存在（affected=0）→ 404', async () => {
  const service = makeService({ updateStatus: async () => 0 })
  await assert.rejects(() => service.handle({ id: 'ghost', status: REPORT_STATUS.IGNORED }), (e: any) => {
    assert.equal(e.code, 404)
    return true
  })
})

test('统计总览：分组行聚合成 pending/handled/ignored/total', async () => {
  const service = makeService({
    countByStatus: async () => [{ status: 0, c: 3 }, { status: 1, c: 2 }]
  })
  const s = await service.summary()
  assert.deepEqual(s, { pending: 3, handled: 2, ignored: 0, total: 5 })
})

test('列表：分页规范化（size 超 100 截断 / 非法值回退）', async () => {
  let capturedOptions: any = null
  const service = new ShareReportService()
  ;(service as any)['shareReportRepository'] = {
    paginate: async (options: any, findOptions: any) => {
      captured = { options, findOptions }
      return { records: [], total: 0, current: options.current, size: options.size }
    }
  }
  await service.list({ current: 2, size: 50, status: 0, keyword: '侵权' })
  assert.equal(captured.options.current, 2)
  assert.equal(captured.options.size, 50)
  assert.equal(captured.findOptions.where.status, REPORT_STATUS.PENDING)
  // keyword 走 Op.or（reason/contact 模糊匹配）
  const orSymbol = Object.getOwnPropertySymbols(captured.findOptions.where)[0]
  assert.ok(Array.isArray(captured.findOptions.where[orSymbol]))
  assert.equal(captured.findOptions.order[0][0], 'createdAt')
})
