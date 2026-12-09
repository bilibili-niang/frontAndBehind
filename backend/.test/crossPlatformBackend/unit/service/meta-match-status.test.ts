/**
 * 刮削状态口径单测（2026-12-09 语义修复）
 *
 * 覆盖 schema/share/matchStatus 的纯函数判定：
 * ① 主绑定命中 / 未命中 / 缺席 三态；
 * ② 条目证据优先：e: 条目已识别时，即使主绑定是 notFound 占位也判 matched（本次修复的核心）；
 * ③ t: 形态条目（externalSource=none）不算识别证据；
 * ④ 脏数据防御：空 source / 空 id / id='0' / 非 matched state 一律不算证据；
 * ⑤ pickMatchedExternalItem 取第一条有效证据；resolve 不再误报 unmatched。
 *
 * 纯函数零依赖，秒级；不触 DB / 网络。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/meta-match-status.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isExternalItemMatched,
  hasExternalMatchedItem,
  pickMatchedExternalItem,
  resolveMetaMatchStatus
} from '@/schema/share/matchStatus'

const bookMeta = { notFound: false }
const notFoundMeta = { notFound: true }
const doubanItem = { externalSource: 'douban', externalId: 123456, matchStatus: 'matched' }
const titleItem = { externalSource: 'none', externalId: null, matchStatus: 'pending' }

test('isExternalItemMatched：只有 e: 条目且状态 matched/verified 才算证据', () => {
  assert.equal(isExternalItemMatched(doubanItem), true)
  assert.equal(isExternalItemMatched({ ...doubanItem, matchStatus: 'verified' }), true)
  // t: 形态条目不是识别结果
  assert.equal(isExternalItemMatched(titleItem), false)
  // 状态未命中 / 未搜索
  assert.equal(isExternalItemMatched({ ...doubanItem, matchStatus: 'pending' }), false)
  assert.equal(isExternalItemMatched({ ...doubanItem, matchStatus: 'notFound' }), false)
  // 脏数据
  assert.equal(isExternalItemMatched({ externalSource: '', externalId: 1, matchStatus: 'matched' }), false)
  assert.equal(isExternalItemMatched({ externalSource: 'douban', externalId: '', matchStatus: 'matched' }), false)
  assert.equal(isExternalItemMatched({ externalSource: 'douban', externalId: '0', matchStatus: 'matched' }), false)
  assert.equal(isExternalItemMatched(null), false)
  assert.equal(isExternalItemMatched(undefined), false)
})

test('hasExternalMatchedItem：集合内任一命中即真', () => {
  assert.equal(hasExternalMatchedItem([]), false)
  assert.equal(hasExternalMatchedItem(null), false)
  assert.equal(hasExternalMatchedItem([titleItem]), false)
  assert.equal(hasExternalMatchedItem([titleItem, doubanItem]), true)
})

test('resolveMetaMatchStatus：条目证据优先于 notFound 占位（修复核心）', () => {
  // 主绑定查无 + 条目已匹配图书 → matched（旧口径会误判 not_found）
  assert.equal(resolveMetaMatchStatus(notFoundMeta, [doubanItem]), 'matched')
  // 主绑定查无 + 只有形态条目 → 仍查无
  assert.equal(resolveMetaMatchStatus(notFoundMeta, [titleItem]), 'not_found')
  // 主绑定查无 + 无条目 → 查无
  assert.equal(resolveMetaMatchStatus(notFoundMeta), 'not_found')
})

test('resolveMetaMatchStatus：主绑定三态派生', () => {
  assert.equal(resolveMetaMatchStatus(null), 'unmatched')
  assert.equal(resolveMetaMatchStatus(undefined), 'unmatched')
  assert.equal(resolveMetaMatchStatus(bookMeta), 'matched')
  assert.equal(resolveMetaMatchStatus({}), 'matched')
  // 主绑定缺席但条目已识别 → matched（不入 unmatched）
  assert.equal(resolveMetaMatchStatus(null, [doubanItem]), 'matched')
})

test('pickMatchedExternalItem：取第一条有效证据，跳过 t: 条目', () => {
  assert.equal(pickMatchedExternalItem([titleItem, doubanItem]), doubanItem)
  assert.equal(pickMatchedExternalItem([titleItem]), null)
  assert.equal(pickMatchedExternalItem([]), null)
  assert.equal(pickMatchedExternalItem(null), null)
})
