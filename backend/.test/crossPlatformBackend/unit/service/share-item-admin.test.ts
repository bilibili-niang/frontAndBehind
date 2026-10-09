/**
 * 条目管理后台纯函数单测（不连 DB）
 *
 * 覆盖 ItemService/admin-helpers.ts 三块纯决策：
 * ① 编辑重键计算与冲突判定（resolveAdminRekey）
 * ② 边 evidence 并集合并（mergeEdgeEvidence：paths 保序去重 + sizeHint 新优先旧兜底）
 * ③ kind / matchStatus / externalSource 枚举白名单校验
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  resolveAdminRekey, mergeEdgeEvidence, mergeEvidencePaths, MAX_EVIDENCE_PATHS,
  isItemKind, isItemMatchStatus, isItemExternalSource,
  ITEM_KINDS, ITEM_MATCH_STATUSES, ITEM_EXTERNAL_SOURCES
} from '@/service/Share/ItemService/admin-helpers'

// ========== ① 重键冲突检测（resolveAdminRekey） ==========

/** 无外部 ID 的 t: 键条目（管理端手工纠错最常见形态：先按标题入库，后补正 ID） */
const tCurrent = { title: '黑镜', kind: 'tv', seasonNumber: 1, externalSource: 'none', externalId: '' }

test('重键：patch 为空/不含键字段 → 键不变、不冲突', () => {
  const r = resolveAdminRekey(tCurrent, { title: tCurrent.title }, 't:黑镜:tv:1', new Set())
  assert.equal(r.groupKey, 't:黑镜:tv:1')
  assert.equal(r.changed, false)
  assert.equal(r.conflict, false)
})

test('重键：改标题 → 新 t: 键；目标键已被其他行占用 → conflict（引导走合并）', () => {
  const r = resolveAdminRekey(tCurrent, { title: '黑镜 黑镜' }, 't:黑镜:tv:1', new Set(['t:黑镜 黑镜:tv:1']))
  assert.equal(r.groupKey, 't:黑镜 黑镜:tv:1')
  assert.equal(r.changed, true)
  assert.equal(r.conflict, true)
})

test('重键：改标题 → 新键未被占用 → conflict=false（放行更新）', () => {
  const r = resolveAdminRekey(tCurrent, { title: '黑镜第一季' }, 't:黑镜:tv:1', new Set(['t:别的条目:movie:0']))
  assert.equal(r.groupKey, 't:黑镜第一季:tv:1')
  assert.equal(r.changed, true)
  assert.equal(r.conflict, false)
})

test('重键：补齐外部 ID → t: 键升 e: 键（同 itemGroupKey 口径）', () => {
  const r = resolveAdminRekey(tCurrent, { externalSource: 'tmdb', externalId: '1396' }, 't:黑镜:tv:1', new Set())
  assert.equal(r.groupKey, 'e:tmdb:1396:1')
  assert.equal(r.changed, true)
  assert.equal(r.conflict, false)
})

test('重键：e: 键条目改季号 → 键随 seasonNumber 变化', () => {
  const eCurrent = { title: '黑镜', kind: 'tv', seasonNumber: 1, externalSource: 'tmdb', externalId: '1396' }
  const r = resolveAdminRekey(eCurrent, { seasonNumber: 4 }, 'e:tmdb:1396:1', new Set(['e:tmdb:1396:4']))
  assert.equal(r.groupKey, 'e:tmdb:1396:4')
  assert.equal(r.conflict, true)
})

test('重键：标题特殊空格（NBSP/U+3000）归一，不产生同义分叉键', () => {
  const r = resolveAdminRekey(
    { ...tCurrent, title: '黑镜\u00a0特别篇' },
    { title: '黑镜\u3000特别篇' },
    't:黑镜 特别篇:tv:1',
    new Set()
  )
  // NBSP 与 U+3000 归一后同键 → 键未变、不冲突
  assert.equal(r.groupKey, 't:黑镜 特别篇:tv:1')
  assert.equal(r.changed, false)
  assert.equal(r.conflict, false)
})

// ========== ② evidence 并集合并（mergeEdgeEvidence） ==========

test('evidence：paths 并集去重且保序（旧路径在前、新路径增量追加）', () => {
  const merged = mergeEdgeEvidence(
    { paths: ['纪录片/第一季/a.mkv', '纪录片/第一季/b.mkv'] },
    { paths: ['纪录片/第一季/b.mkv', '纪录片/第一季/c.mkv'] }
  )
  assert.deepEqual(merged?.paths, ['纪录片/第一季/a.mkv', '纪录片/第一季/b.mkv', '纪录片/第一季/c.mkv'])
})

test('evidence：sizeHint 新值有 → 取新；新值无 → 保留旧', () => {
  const takeNew = mergeEdgeEvidence({ paths: ['a'], sizeHint: '1GB' }, { paths: ['b'], sizeHint: '2GB' })
  assert.equal(takeNew?.sizeHint, '2GB')
  const keepOld = mergeEdgeEvidence({ paths: ['a'], sizeHint: '1GB' }, { paths: ['b'] })
  assert.equal(keepOld?.sizeHint, '1GB')
})

test('evidence：两边全空 → null；仅入边有值 → 原样承接', () => {
  assert.equal(mergeEdgeEvidence(null, null), null)
  const fromNull = mergeEdgeEvidence(null, { paths: ['x/1.mkv'] })
  assert.deepEqual(fromNull?.paths, ['x/1.mkv'])
  const emptyIncoming = mergeEdgeEvidence({ paths: ['a'] }, null)
  assert.deepEqual(emptyIncoming?.paths, ['a'])
})

test('evidence：mergeEvidencePaths 丢空白项 + 封顶 MAX_EVIDENCE_PATHS 防撑爆 JSON', () => {
  assert.deepEqual(mergeEvidencePaths(null, ['a', '  ', '']), ['a'])
  const many = Array.from({ length: MAX_EVIDENCE_PATHS + 5 }, (_, i) => `p${i}`)
  const capped = mergeEvidencePaths(null, many)
  assert.equal(capped?.length, MAX_EVIDENCE_PATHS)
  assert.deepEqual(capped, many.slice(0, MAX_EVIDENCE_PATHS))
})

// ========== ③ 枚举白名单校验 ==========

test('枚举：kind 九值白名单（isItemKind）', () => {
  assert.equal(ITEM_KINDS.length, 9)
  for (const k of ITEM_KINDS) assert.equal(isItemKind(k), true)
  assert.equal(isItemKind('film'), false)
  assert.equal(isItemKind(''), false)
  assert.equal(isItemKind(123), false)
  assert.equal(isItemKind(null), false)
  assert.equal(isItemKind(undefined), false)
})

test('枚举：matchStatus 四值白名单（isItemMatchStatus）', () => {
  assert.equal(ITEM_MATCH_STATUSES.length, 4)
  for (const s of ITEM_MATCH_STATUSES) assert.equal(isItemMatchStatus(s), true)
  assert.equal(isItemMatchStatus('failed'), false)
  assert.equal(isItemMatchStatus(0 as unknown as string), false)
})

test('枚举：externalSource 白名单（isItemExternalSource；2026-10-09 起派生自 ShareItem 真源=7 来源+custom+none）', () => {
  assert.equal(ITEM_EXTERNAL_SOURCES.length, 9)
  for (const s of ITEM_EXTERNAL_SOURCES) assert.equal(isItemExternalSource(s), true)
  assert.equal(isItemExternalSource('douban'), true) // 2026-10-09 豆瓣书籍源接入
  assert.equal(isItemExternalSource('unknown'), false)
  assert.equal(isItemExternalSource({}), false)
})
