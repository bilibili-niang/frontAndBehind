import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeRematchFieldMask } from '../../../../apps/crossPlatformBackend/src/service/Share/RematchBatchService/fieldMask'

test('fieldMask 归一化：未传 mask 默认只换主绑定，不碰 title/manualMatch', () => {
  const mask = normalizeRematchFieldMask(undefined, false)
  assert.deepEqual(mask, { share: ['tmdbMeta'] })
})

test('fieldMask 归一化：force 时强制带 manualMatch 掩码（解锁双重门控第一道）', () => {
  const mask = normalizeRematchFieldMask(undefined, true)
  assert.deepEqual(mask, { share: ['tmdbMeta', 'manualMatch'] })
})

test('fieldMask 归一化：显式传入的 item/edge 原样保留，share 去重', () => {
  const mask = normalizeRematchFieldMask(
    { item: ['title', 'year'], edge: ['status'], share: ['tmdbMeta', 'title'] },
    false
  )
  assert.deepEqual(mask.item, ['title', 'year'])
  assert.deepEqual(mask.edge, ['status'])
  assert.deepEqual(mask.share, ['tmdbMeta', 'title'])
})

test('fieldMask 归一化：force 且已含 manualMatch 不重复追加', () => {
  const mask = normalizeRematchFieldMask({ share: ['manualMatch', 'title'] }, true)
  assert.deepEqual(mask.share, ['manualMatch', 'title', 'tmdbMeta'])
  assert.equal(new Set(mask.share).size, mask.share.length)
})

test('fieldMask 归一化：非 force 绝不擅自加入 manualMatch（最小权限）', () => {
  const mask = normalizeRematchFieldMask({ share: ['title'] }, false)
  assert.ok(!mask.share?.includes('manualMatch'))
})
