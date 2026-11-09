/**
 * workflowEnums 单测（Wave2 mu / 方案 §5 矩阵 config）
 *
 * Workflow 域枚举（枚举完整性/映射关系断言）：
 * ① RUN_STATUS_VALUES / STEP_STATUS_VALUES 从 @zandian/contracts 契约派生，非空且无重复；
 * ② NODE_TYPES 含核心编排节点（start/condition/output/llm/...）与全部子流程/运维节点代表；
 * ③ MAIL_TEMPLATE_SOURCE 映射契约（ai/manual）。
 *
 * ⚠️ 已知现状（只记录不改产码，方案 §9）：NODE_TYPES 中 linkCheckList/linkCheckProbe/linkCheckSummary
 *    重复登记两次——本测试不断言唯一性，重复项已上报 Lead 汇总"后续重构建议"。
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
  const integrations = ['shareQuery', 'shareUpdate', 'mailSend', 'aiReview', 'linkCheck', 'resupplyFind', 'shareHealth', 'alertCheck', 'tvFollow', 'metaEnrichOne', 'panCrawlSearch', 'quarkKeepAlive', 'seoPushEngines', 'dataCleanCronLogs', 'contentDedupRun', 'mailReportSend', 'tmdbIngestRound', 'telegramChannelPull', 'itemAutoMatchOne', 'treeRefreshOne', 'panCrawlZombieGuard']
  for (const t of integrations) {
    assert.ok(types.includes(t), `集成节点 ${t} 应在 NODE_TYPES`)
  }
  assert.ok(types.length >= 50, `节点规模合理（现状约 57 项含重复登记），实际 ${types.length}`)
})

// 已知缺陷锁定（方案 §12）：三个 linkCheck 节点在 NODE_TYPES 重复登记。
// 修复后本用例应改为断言每个类型仅出现 1 次，请勿直接删除。
test('④ 现状锁定：linkCheck 三节点在 NODE_TYPES 各重复登记 2 次', () => {
  const types = NODE_TYPES as readonly string[]
  for (const t of ['linkCheckList', 'linkCheckProbe', 'linkCheckSummary']) {
    assert.equal(types.filter(x => x === t).length, 2, `${t} 当前应重复登记 2 次（缺陷现状）`)
  }
})

test('③ MAIL_TEMPLATE_SOURCE 映射契约（ai/manual）', () => {
  assert.deepEqual(MAIL_TEMPLATE_SOURCE, { AI: 'ai', MANUAL: 'manual' })
  assert.equal(typeof MAIL_TEMPLATE_SOURCE.AI, 'string')
  assert.equal(typeof MAIL_TEMPLATE_SOURCE.MANUAL, 'string')
})
