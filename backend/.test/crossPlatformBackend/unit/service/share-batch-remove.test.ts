/**
 * 批量软删划分纯函数单测（不连 DB）
 *
 * 覆盖 .docs/10-26/全栈优化整改需求文档.md §5-A1 的划分口径：
 * partitionSoftDeletable（请求 ids ∩ 存活行 → toDelete 去重保序，其余计 skipped），
 * 语义与原逐条循环逐一对齐（活行删一次/已删跳过/不存在跳过/空数组短路）。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { partitionSoftDeletable } from '@/service/Share/ShareService/batchRemove'

test('划分：空数组短路 → toDelete 空、skipped 0', () => {
  const r = partitionSoftDeletable([], ['a'])
  assert.deepEqual(r, { toDelete: [], skipped: 0 })
})

test('划分：全部为活行 → 全删、skipped 0', () => {
  const r = partitionSoftDeletable(['a', 'b', 'c'], ['a', 'b', 'c'])
  assert.deepEqual(r, { toDelete: ['a', 'b', 'c'], skipped: 0 })
})

test('划分：已软删/不存在 id 计 skipped 不报错', () => {
  // b 已软删（不在 liveIds）、x 不存在
  const r = partitionSoftDeletable(['a', 'b', 'x'], ['a', 'c'])
  assert.deepEqual(r, { toDelete: ['a'], skipped: 2 })
})

test('划分：重复请求同一活行 → 只删一次，第二次计 skipped（对齐原逐条循环）', () => {
  const r = partitionSoftDeletable(['a', 'a', 'a'], ['a'])
  assert.deepEqual(r, { toDelete: ['a'], skipped: 2 })
})

test('划分：toDelete 按请求顺序去重保序（不随 liveIds 顺序漂移）', () => {
  const r = partitionSoftDeletable(['c', 'a', 'b', 'a'], ['a', 'b', 'c'])
  assert.deepEqual(r.toDelete, ['c', 'a', 'b'])
  assert.equal(r.skipped, 1)
})

test('划分：liveIds 为空（全不存在/已删）→ 全部 skipped', () => {
  const r = partitionSoftDeletable(['a', 'b'], [])
  assert.deepEqual(r, { toDelete: [], skipped: 2 })
})

test('划分：500 id 混合场景（活/已删/重复/不存在）计数正确', () => {
  const requestIds: string[] = []
  const liveIds: string[] = []
  // 200 活行 + 100 重复请求活行 + 100 已删 + 100 不存在
  for (let i = 0; i < 200; i++) {
    const id = `live-${i}`
    liveIds.push(id)
    requestIds.push(id)
  }
  for (let i = 0; i < 100; i++) requestIds.push(`live-${i % 200}`)
  for (let i = 0; i < 100; i++) requestIds.push(`deleted-${i}`)
  for (let i = 0; i < 100; i++) requestIds.push(`missing-${i}`)

  const r = partitionSoftDeletable(requestIds, liveIds)
  assert.equal(r.toDelete.length, 200)
  assert.equal(r.skipped, 300)
  assert.equal(requestIds.length, r.toDelete.length + r.skipped)
})
