/**
 * schema/workflow 4 模型契约单测（Wave2 mu / 方案 §5 矩阵 schema）
 *
 * 覆盖（Sequelize 模型属性契约 + 内存 validate 分支——纯内存零外呼）：
 * ① 4 个模型 tableName 契约；
 * ② WorkflowDefinition 深测：自增整型主键、name/nodes/edges 必填、description/enabled 默认值、
 *    build validate 缺 name → notNull、合法定义（vue-flow 画布结构）通过；
 * ③ WorkflowRun 深测：definitionSnapshot/status/triggeredBy 必填、缺 status → notNull；
 * ④ WorkflowRunStep / WorkflowEmailTemplate 浅契约。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/schema/workflow.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type Model from 'sequelize/types/lib/model'
import { Sequelize } from 'sequelize-typescript'
import WorkflowDefinition from '../../../../apps/crossPlatformBackend/src/schema/workflow/WorkflowDefinition'
import WorkflowRun from '../../../../apps/crossPlatformBackend/src/schema/workflow/WorkflowRun'
import WorkflowRunStep from '../../../../apps/crossPlatformBackend/src/schema/workflow/WorkflowRunStep'
import WorkflowEmailTemplate from '../../../../apps/crossPlatformBackend/src/schema/workflow/WorkflowEmailTemplate'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// sequelize-typescript 模型需挂到 Sequelize 实例（addModels）后 build/validate 才可用（纯内存不触网）
let seq: Sequelize
before(() => {
  seq = new Sequelize({
    dialect: 'mysql',
    host: '127.0.0.1',
    logging: false,
    models: [WorkflowDefinition, WorkflowRun, WorkflowRunStep, WorkflowEmailTemplate]
  })
})
after(async () => {
  try {
    await seq.close()
  } catch {
    // ignore
  }
})

const attrsOf = (m: unknown): Record<string, any> =>
  (m as unknown as { rawAttributes: Record<string, any> }).rawAttributes

async function validateOf(instance: Model): Promise<Array<{ path?: string; validatorKey?: string }> | null> {
  try {
    await instance.validate()
    return null
  } catch (err: unknown) {
    const e = err as { errors?: Array<{ path?: string; validatorKey?: string }> }
    return e.errors ?? [{ path: '(unknown)', message: String(err) }]
  }
}

const tableNameOf = (m: unknown): string =>
  (m as unknown as { getTableName(): unknown }).getTableName() as string

test('① 4 个 workflow 模型 tableName 契约', () => {
  assert.equal(tableNameOf(WorkflowDefinition), 'workflow_definition')
  assert.equal(tableNameOf(WorkflowRun), 'workflow_run')
  assert.equal(tableNameOf(WorkflowRunStep), 'workflow_run_step')
  assert.equal(tableNameOf(WorkflowEmailTemplate), 'workflow_email_template')
})

test('②a WorkflowDefinition：自增主键 + 必填/默认值契约', () => {
  const attrs = attrsOf(WorkflowDefinition)
  assert.equal(attrs.id.autoIncrement, true, '主键为自增整型')
  assert.equal(attrs.name.allowNull, false, '名称必填')
  assert.equal(attrs.nodes.allowNull, false, '画布节点必填')
  assert.equal(attrs.edges.allowNull, false, '画布连线必填')
  assert.equal(attrs.description.defaultValue, '')
  assert.equal(attrs.enabled.defaultValue, 1, '默认启用')
  assert.ok(attrs.settings.allowNull !== false, 'settings 允许为空')
})

test('②b WorkflowDefinition：build validate——name 显式 null 报 notNull；合法画布定义通过', async () => {
  const missing = WorkflowDefinition.build({ name: null, nodes: [], edges: [] })
  const errors = await validateOf(missing)
  assert.ok(errors?.some((e) => e.path === 'name' && e.validatorKey === 'is_null'), 'name=null 应报 notNull')

  const ok = WorkflowDefinition.build({
    name: '链接巡检日报',
    description: '每日巡检',
    nodes: [{ id: 'n1', type: 'start', position: { x: 0, y: 0 }, config: {} }],
    edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    enabled: 1
  })
  assert.equal(await validateOf(ok), null, '合法定义通过内存校验')
})

test('③a WorkflowRun：运行实例契约（快照/状态/触发人必填）', () => {
  const attrs = attrsOf(WorkflowRun)
  assert.equal(attrs.definitionId.allowNull, false)
  assert.equal(attrs.definitionName.allowNull, false)
  assert.equal(attrs.definitionSnapshot.allowNull, false, '定义快照必填（历史 run 可回看）')
  assert.equal(attrs.status.allowNull, false, '运行状态必填')
  assert.equal(attrs.triggeredBy.allowNull, false, '触发人必填')
  assert.equal(attrs.updatedAt, undefined, 'run 表无 updatedAt（timestamps+updatedAt:false）')
})

test('③b WorkflowRun：build validate——status/triggeredBy 显式 null 报 notNull；合法运行通过', async () => {
  const missing = WorkflowRun.build({
    definitionId: 1,
    definitionName: '巡检',
    definitionSnapshot: null,
    status: null,
    triggeredBy: null
  })
  const errors = await validateOf(missing)
  assert.ok(errors?.some((e) => e.path === 'status' && e.validatorKey === 'is_null'))
  assert.ok(errors?.some((e) => e.path === 'triggeredBy' && e.validatorKey === 'is_null'))

  const ok = WorkflowRun.build({
    definitionId: 1,
    definitionName: '巡检',
    definitionSnapshot: { nodes: [], edges: [] },
    status: 'running',
    triggeredBy: 'u-1001'
  })
  assert.equal(await validateOf(ok), null)
})

test('④ 浅契约：WorkflowRunStep / WorkflowEmailTemplate 可实例化且具备属性元数据', () => {
  for (const model of [WorkflowRunStep, WorkflowEmailTemplate]) {
    assert.equal(typeof model, 'function')
    assert.ok(Object.keys(attrsOf(model)).length > 0, `模型 ${model.name} 具备属性元数据`)
    model.build()
  }
})
