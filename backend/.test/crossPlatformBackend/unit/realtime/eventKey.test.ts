/**
 * realtime/eventKey 单测（Wave2 mu / 方案 §5 矩阵 realtime）
 *
 * 覆盖 WS 事件 key 白名单与构造函数（纯字符串/正则，零外呼）：
 * ① 全部 create*EventKey 产出的 key 均通过 isAllowedEventKey 白名单（构造器与正则同源一致性）；
 * ② roundtrip：parseEventKey 能解析 create 产出的 key 且 namespace/任务 id/phase 正确；
 * ③ 非法 key（空串/乱串/非法 phase/runId 非数字）→ isAllowedEventKey=false 且 parseEventKey=null；
 * ④ workflow run key（数字 runId）通过白名单；
 * ⑤ createShareMetaEnrichEventKey 构造的 key 不在白名单（源码注释：前缀有意废弃——现状断言）；
 * ⑥ user-message key 通过白名单但 parseEventKey 返回 null（parse 无该分支——现状）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/realtime/eventKey.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { WS_EVENT } from '@zandian/contracts'
import {
  createPanCrawlEventKey,
  createShareLinkCheckEventKey,
  createShareTmdbEnrichEventKey,
  createShareFileTreeRefreshEventKey,
  createShareExcelImportEventKey,
  createShareItemEnrichEventKey,
  createShareAiReviewEventKey,
  createShareMetaEnrichEventKey,
  createUserMessageEventKey,
  isAllowedEventKey,
  parseEventKey
} from '../../../../apps/crossPlatformBackend/src/realtime/eventKey'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯字符串测试，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① 全部 create*EventKey 产出的 key 均通过 isAllowedEventKey 白名单', () => {
  const keys = [
    createPanCrawlEventKey('task-01', 'progress'),
    createPanCrawlEventKey('task-01', 'finished'),
    createShareLinkCheckEventKey('job-9', 'progress'),
    createShareTmdbEnrichEventKey('job-9', 'finished'),
    createShareFileTreeRefreshEventKey('job-9', 'progress'),
    createShareExcelImportEventKey('job-9', 'finished'),
    createShareItemEnrichEventKey('job-9', 'progress'),
    createShareAiReviewEventKey('run-77', 'finished'),
    createUserMessageEventKey('u-1001')
  ]
  for (const key of keys) {
    assert.equal(isAllowedEventKey(key), true, `构造器产出的 key 应入白名单：${key}`)
  }
})

test('② roundtrip：parseEventKey 解析 create 产出的 key（namespace/任务 id/phase）', () => {
  const pc = parseEventKey(createPanCrawlEventKey('task-01', 'resource'))
  assert.ok(pc, 'pan-crawl key 应可解析')
  assert.deepEqual(pc, { namespace: 'pan-crawl', taskId: 'task-01', event: 'resource' })

  const lc = parseEventKey(createShareLinkCheckEventKey('job-9', 'progress'))
  assert.ok(lc)
  assert.deepEqual(lc, { namespace: 'share-link-check', jobId: 'job-9', event: 'progress' })

  const tmdb = parseEventKey(createShareTmdbEnrichEventKey('job-10', 'finished'))
  assert.deepEqual(tmdb, { namespace: 'share-tmdb-enrich', jobId: 'job-10', event: 'finished' })

  const tree = parseEventKey(createShareFileTreeRefreshEventKey('job-11', 'progress'))
  assert.deepEqual(tree, { namespace: 'share-file-tree-refresh', jobId: 'job-11', event: 'progress' })

  const excel = parseEventKey(createShareExcelImportEventKey('job-12', 'finished'))
  assert.deepEqual(excel, { namespace: 'share-excel-import', jobId: 'job-12', event: 'finished' })

  const item = parseEventKey(createShareItemEnrichEventKey('job-13', 'progress'))
  assert.deepEqual(item, { namespace: 'share-item-enrich', jobId: 'job-13', event: 'progress' })

  const ai = parseEventKey(createShareAiReviewEventKey('run-77', 'finished'))
  assert.deepEqual(ai, { namespace: 'share-ai-review', runId: 'run-77', event: 'finished' })
})

test('③ 非法 key：空串/乱串/非法 phase → 拒绝且 parse 为 null', () => {
  const badKeys = [
    '',
    'totally-random',
    `${WS_EVENT.PAN_CRAWL}:task:task-01:bogus-phase`, // phase 不在值域
    `${WS_EVENT.SHARE_LINK_CHECK}:job-9:progress:extra`, // 多余段
    `${WS_EVENT.USER_MESSAGE}:u-1001:extra` // 多余段
  ]
  for (const key of badKeys) {
    assert.equal(isAllowedEventKey(key), false, `非法 key 应拒绝：${key}`)
    assert.equal(parseEventKey(key), null, `非法 key parse 应为 null：${key}`)
  }
})

test('④ workflow run key（数字 runId）通过白名单；非数字 runId 拒绝', () => {
  const okKey = `${WS_EVENT.WORKFLOW_RUN}:42`
  assert.equal(isAllowedEventKey(okKey), true, '数字 runId 应通过')
  assert.equal(isAllowedEventKey(`${WS_EVENT.WORKFLOW_RUN}:run-42`), false, '非数字 runId 拒绝（正则锚定 [0-9]+）')
  assert.equal(isAllowedEventKey(`${WS_EVENT.WORKFLOW_RUN}:`), false, '空 runId 拒绝')
})

test('⑤ createShareMetaEnrichEventKey 构造的 key 不在白名单（前缀有意废弃——现状断言）', () => {
  const key = createShareMetaEnrichEventKey('job-99', 'progress')
  assert.equal(isAllowedEventKey(key), false, 'meta-enrich 前缀已废弃于白名单（构造函数仍保留供 MetaEnrichService 使用）')
})

test('⑥ user-message key 通过白名单但 parseEventKey 返回 null（parse 无该分支——现状）', () => {
  const key = createUserMessageEventKey('u-1001')
  assert.equal(isAllowedEventKey(key), true)
  assert.equal(parseEventKey(key), null, 'parseEventKey 不覆盖 user-message 命名空间（现状行为）')
})
