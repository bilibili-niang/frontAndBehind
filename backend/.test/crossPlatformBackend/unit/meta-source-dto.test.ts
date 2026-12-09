/**
 * meta DTO 来源校验回归测试（2026-12-09 douban 400 bug）：
 * 验证 z.enum(META_SOURCES) 派生覆盖全部 7 来源（含 douban），拒绝非法值。
 * 与 controller 修复后的表达式同构（parity 哨兵保证 controller 确用此派生）。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { z } from 'koa-swagger-decorator'
import { META_SOURCES } from '@zandian/contracts'

const sourceSchema = z.object({
  source: z.enum(META_SOURCES).optional()
})

test('meta-manual-bind source DTO：契约全部 7 来源均通过（含此前漏掉的 douban）', () => {
  for (const source of META_SOURCES) {
    const r = sourceSchema.safeParse({ source })
    assert.equal(r.success, true, `source=${source} 应通过校验`)
  }
  assert.ok(META_SOURCES.includes('douban'), '契约 META_SOURCES 应含 douban')
  assert.equal(sourceSchema.safeParse({ source: 'douban' }).success, true, 'douban 必须被接受（400 bug 回归点）')
})

test('meta-manual-bind source DTO：非法来源仍被拒绝', () => {
  assert.equal(sourceSchema.safeParse({ source: 'not_a_source' }).success, false)
  assert.equal(sourceSchema.safeParse({ source: '' }).success, false)
  // optional：不传也通过
  assert.equal(sourceSchema.safeParse({}).success, true)
})
