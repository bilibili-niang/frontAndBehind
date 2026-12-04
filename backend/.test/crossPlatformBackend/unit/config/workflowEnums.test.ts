/**
 * workflowEnums 单测（Wave2 mu / 方案 §5 矩阵 config）
 *
 * Workflow 域枚举（枚举完整性/映射关系断言）：
 * ① RUN_STATUS_VALUES / STEP_STATUS_VALUES 从 @zandian/contracts 契约派生，非空且无重复；
 * ② NODE_TYPES 含核心编排节点（start/condition/output/llm/...）与全部子流程/运维节点代表；
 * ③ MAIL_TEMPLATE_SOURCE 映射契约（ai/manual）。
 *
 * ✅ 2026-11-19 P4 修复：NODE_TYPES 三项重复登记（linkCheckList/linkCheckProbe/linkCheckSummary）
 *    已删除（与 nodeRegistry 注册、nodes/ 实现 type 字段三方对账一致）；
 *    用例 ④ 已按原注释预告改为唯一性断言。
 * ✅ 2026-12-04 修正：② 中过期断言 aiReview → aiReviewBatch（节点早已改名，测试未同步）；
 *    ④ 基线 66 → 67（+dataCleanWorkflowRuns/+dataCleanIllegalRequests，日志表治理 P0/P2）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/config/workflowEnums.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  RUN_STATUS,
  RUN_STATUS_VALUES,
  STEP_STATUS,
  STEP_STATUS_VALUES,
  NODE_TYPES,
  MAIL_TEMPLATE_SOURCE
} from '../../../../apps/crossPlatformBackend/src/config/workflowEnums'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯枚举测试，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① RUN/STEP 状态值由契约派生：非空、无重复、与真源键集一致', () => {
  assert.ok(RUN_STATUS_VALUES.length > 0, 'RUN_STATUS_VALUES 非空')
  assert.ok(STEP_STATUS_VALUES.length > 0, 'STEP_STATUS_VALUES 非空')
  assert.equal(new Set(RUN_STATUS_VALUES).size, RUN_STATUS_VALUES.length, '运行状态无重复')
  assert.equal(new Set(STEP_STATUS_VALUES).size, STEP_STATUS_VALUES.length, '步骤状态无重复')
  // 与契约真源互为镜像（派生关系防手工漂移）
  assert.deepEqual(RUN_STATUS_VALUES.slice().sort(), Object.values(RUN_STATUS).slice().sort())
  assert.deepEqual(STEP_STATUS_VALUES.slice().sort(), Object.values(STEP_STATUS).slice().sort())
  // 现状契约：运行态含 running/failed 代表值（防契约真源被误清空）
  const runStrings = RUN_STATUS_VALUES.map(String)
  assert.ok(runStrings.includes('running'), '运行态应含 running')
  assert.ok(runStrings.includes('failed'), '运行态应含 failed')
})

test('② NODE_TYPES：核心编排节点 + 代表性集成/运维节点在册', () => {
  const types = NODE_TYPES as readonly string[]
  const core = ['start', 'condition', 'output', 'llm', 'template', 'jsonExtract', 'http', 'forEach', 'subflow']
  for (const t of core) {
    assert.ok(types.includes(t), `核心节点 ${t} 应在 NODE_TYPES`)
  }
  const integrations = ['shareQuery', 'shareUpdate', 'mailSend', 'aiReviewBatch', 'linkCheck', 'resupplyFind', 'shareHealth', 'alertCheck', 'tvFollow', 'metaEnrichOne', 'panCrawlSearch', 'quarkKeepAlive', 'seoPushEngines', 'dataCleanCronLogs', 'dataCleanWorkflowRuns', 'dataCleanIllegalRequests', 'contentDedupRun', 'mailReportSend', 'tmdbIngestRound', 'telegramChannelPull', 'itemAutoMatchOne', 'treeRefreshOne', 'panCrawlZombieGuard']
  for (const t of integrations) {
    assert.ok(types.includes(t), `集成节点 ${t} 应在 NODE_TYPES`)
  }
  assert.ok(types.length >= 50, `节点规模合理（2026-12-04 基线 67 项），实际 ${types.length}`)
})

// 2026-11-19 P4 修复后：重复登记已删，原「缺陷现状锁定」按原注释预告改为唯一性断言——
// 任何类型重复登记（数组冗余/合并冲突回潮）都算回归
test('④ NODE_TYPES 唯一性：全部节点类型各登记 1 次（P4 修复防回潮）', () => {
  const types = NODE_TYPES as readonly string[]
  assert.equal(new Set(types).size, types.length, `NODE_TYPES 应无重复登记（当前 ${types.length} 项、去重 ${new Set(types).size}）`)
  // 与 registry 执行器注册量一致（防两表漂移）
  assert.equal(types.length, 67, 'NODE_TYPES 应为 67 项（2026-12-04 日志表治理 +2 基线）')
})

test('③ MAIL_TEMPLATE_SOURCE 映射契约（ai/manual）', () => {
  assert.deepEqual(MAIL_TEMPLATE_SOURCE, { AI: 'ai', MANUAL: 'manual' })
  assert.equal(typeof MAIL_TEMPLATE_SOURCE.AI, 'string')
  assert.equal(typeof MAIL_TEMPLATE_SOURCE.MANUAL, 'string')
})
