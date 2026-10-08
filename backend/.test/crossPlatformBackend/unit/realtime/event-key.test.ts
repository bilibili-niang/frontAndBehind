/**
 * realtime/eventKey 单测：订阅白名单与 key 解析（2026-10-08 补 ai-review 通道回归）
 *
 * 背景：createShareAiReviewEventKey 工厂早于白名单正则存在，share:ai-review:* 订阅
 * 曾被 wsGateway 的 isAllowedEventKey 静默拒绝（审查 2026-10-08 F1 修复）。
 * 本测试锁死「工厂能产出的 key 必须能过白名单且可解析」的不变量。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isAllowedEventKey,
  parseEventKey,
  createPanCrawlEventKey,
  createShareLinkCheckEventKey,
  createShareTmdbEnrichEventKey,
  createShareFileTreeRefreshEventKey,
  createShareExcelImportEventKey,
  createShareItemEnrichEventKey,
  createShareAiReviewEventKey,
  createUserMessageEventKey
} from '@/realtime/eventKey'

test('ai-review：工厂产出的 key 过白名单且可解析', () => {
  const progress = createShareAiReviewEventKey('run123', 'progress')
  const finished = createShareAiReviewEventKey('run123', 'finished')
  assert.equal(isAllowedEventKey(progress), true)
  assert.equal(isAllowedEventKey(finished), true)
  assert.deepEqual(parseEventKey(progress), { namespace: 'share-ai-review', runId: 'run123', event: 'progress' })
  assert.deepEqual(parseEventKey(finished), { namespace: 'share-ai-review', runId: 'run123', event: 'finished' })
})

test('ai-review：非 progress/finished 事件的 key 不在白名单', () => {
  assert.equal(isAllowedEventKey('share:ai-review:run123:status'), false)
})

test('既有七类通道回归：工厂 key 全部过白名单', () => {
  const keys = [
    createPanCrawlEventKey('t1', 'status'),
    createPanCrawlEventKey('t1', 'progress'),
    createPanCrawlEventKey('t1', 'resource'),
    createPanCrawlEventKey('t1', 'finished'),
    createShareLinkCheckEventKey('j1', 'progress'),
    createShareTmdbEnrichEventKey('j2', 'finished'),
    createShareFileTreeRefreshEventKey('j3', 'progress'),
    createShareExcelImportEventKey('j4', 'progress'),
    createShareItemEnrichEventKey('j5', 'finished'),
    createUserMessageEventKey('u1')
  ]
  for (const k of keys) assert.equal(isAllowedEventKey(k), true, `应放行: ${k}`)
})

test('白名单拒绝：未知前缀与畸形 key', () => {
  assert.equal(isAllowedEventKey('share:unknown:id:progress'), false)
  assert.equal(isAllowedEventKey(''), false)
  assert.equal(isAllowedEventKey('share:ai-review:'), false)
  assert.equal(isAllowedEventKey('user-message:'), false)
})
