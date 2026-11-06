/**
 * Workflow 纯函数型节点与模板插值器单元测试（方案 §5 svc 矩阵：55 节点抽样 3 个）
 *
 * 抽样对象（均为零外部依赖的纯逻辑执行器，勘察自 src/service/Workflow/nodes/）：
 *   ① utils/template：resolvePath 点路径/下标、interpolateValue 全串引用保类型/混排替换/
 *      未命中抛错（strict）/SKIPPED_MARKER 空串契约、interpolateText/interpolateConfig
 *   ② nodes/condition：三段式条件 10 操作符矩阵 + 数字自动转型 + 未知操作符/缺配置拒绝
 *   ③ nodes/jsonExtract：点路径取值 / [*] 通配取数组字段 / 未命中与非数组拒绝
 *   ④ nodes/arrayOps：filter/sort/slice/pluck/unique/length 六操作 + 参数缺失与非数组拒绝
 * 手法：构造最小 NodeRunContext（config/vars/signal），直接调用执行器 run()；零 DB、零网络。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/WorkflowNodes.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import {
  resolvePath,
  interpolateValue,
  interpolateText,
  interpolateConfig,
  SKIPPED_MARKER
} from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/template'
import { conditionNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/condition'
import { jsonExtractNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/jsonExtract'
import { arrayOpsNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/arrayOps'
import type { NodeRunContext } from '../../../../apps/crossPlatformBackend/src/service/Workflow/types'
import { NodeRunError } from '../../../../apps/crossPlatformBackend/src/service/Workflow/types'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

/** 最小可执行 ctx：节点执行器只依赖 config/vars/signal */
function makeCtx(config: Record<string, any>, vars: Record<string, any> = {}): NodeRunContext {
  return {
    nodeId: 'n-test',
    nodeName: '测试节点',
    config,
    vars,
    signal: new AbortController().signal
  }
}

// ---------------------------------------------------------------------------
// ① utils/template 模板插值器
// ---------------------------------------------------------------------------

test('① resolvePath：点路径 + 下标下钻，未命中返回 undefined', () => {
  const root = { a: { b: [{ c: 42 }], s: 'str' } }
  assert.equal(resolvePath(root, 'a.b[0].c'), 42)
  assert.equal(resolvePath(root, 'a.s'), 'str')
  assert.equal(resolvePath(root, 'a.b.1'), undefined, '数组下标越界 undefined')
  assert.equal(resolvePath(root, 'missing.deep'), undefined)
  assert.equal(resolvePath(null, 'a'), undefined)
})

test('② interpolateValue：全串引用保原始类型（数组/对象不字符串化）', () => {
  const list = [1, 2, 3]
  assert.equal(interpolateValue('{{items}}', { scope: { items: list } }), list, '同一引用（保类型）')
  const obj = { k: 1 }
  assert.equal(interpolateValue('{{o}}', { scope: { o: obj } }), obj)
  assert.equal(interpolateValue('{{n}}', { scope: { n: 7 } }), 7)
})

test('③ interpolateValue：混排字符串替换；对象 JSON 序列化；null 空串', () => {
  assert.equal(interpolateValue('Hi {{u.name}}!', { scope: { u: { name: 'tom' } } }), 'Hi tom!')
  assert.equal(interpolateValue('{{a}}-{{b}}', { scope: { a: 'x', b: 'y' } }), 'x-y')
  assert.equal(interpolateValue('data: {{o}}', { scope: { o: { k: 1 } } }), 'data: {"k":1}')
  assert.equal(interpolateValue('v={{n}}', { scope: { n: null } }), 'v=')
  assert.equal(interpolateValue('无引用原文', { scope: {} }), '无引用原文')
})

test('④ interpolateValue strict 默认抛错；strict:false 保留原文（预览场景）', () => {
  assert.throws(() => interpolateValue('{{ghost.x}}', { scope: {} }), /变量引用未命中/)
  assert.equal(
    interpolateValue('a {{ghost.x}} b', { scope: {}, strict: false }),
    'a {{ghost.x}} b',
    '非严格模式保留占位原文'
  )
})

test('⑤ SKIPPED_MARKER：跳过节点引用解析为空串（分支汇聚契约）', () => {
  assert.equal(interpolateValue('{{m}}', { scope: { m: SKIPPED_MARKER } }), '')
  assert.equal(interpolateValue('x{{m}}y', { scope: { m: SKIPPED_MARKER } }), 'xy')
  // 路径中段命中 marker 同样传播
  const scope = { f: SKIPPED_MARKER }
  assert.equal(interpolateValue('{{f.text}}', { scope }), '', 'f.text 下钻途中命中 marker → 空串')
})

test('⑥ interpolateText 非字符串结果转字符串；interpolateConfig 只插值字符串字段', () => {
  assert.equal(interpolateText('{{n}}', { n: 5 }), '5')
  assert.deepEqual(
    interpolateConfig({ a: '{{v}}', b: 7, c: null }, { v: 'ok' }),
    { a: 'ok', b: 7, c: null }
  )
})

// ---------------------------------------------------------------------------
// ② condition 条件分支节点
// ---------------------------------------------------------------------------

test('⑦ condition：eq/ne 数字自动转型（字符串 42 等价数值 42）', async () => {
  const r1 = await conditionNode.run(makeCtx({ left: '{{start.limit}}', operator: 'eq', right: '42' }, { start: { limit: '42' } }))
  assert.equal(r1.result, true)
  assert.deepEqual({ left: r1.left, right: r1.right, operator: r1.operator }, { left: 42, right: 42, operator: 'eq' })
  const r2 = await conditionNode.run(makeCtx({ left: 'a', operator: 'ne', right: 'b' }))
  assert.equal(r2.result, true)
  const r3 = await conditionNode.run(makeCtx({ left: '10.0', operator: 'eq', right: '10' }))
  assert.equal(r3.result, true, 'Number 归一后相等')
})

test('⑧ condition：数值比较 gt/lt/gte/lte 走数字序', async () => {
  assert.equal((await conditionNode.run(makeCtx({ left: '10', operator: 'gt', right: '9' }))).result, true)
  assert.equal((await conditionNode.run(makeCtx({ left: '9', operator: 'gt', right: '10' }))).result, false)
  assert.equal((await conditionNode.run(makeCtx({ left: '3', operator: 'lt', right: '10' }))).result, true)
  assert.equal((await conditionNode.run(makeCtx({ left: '10', operator: 'gte', right: '10' }))).result, true)
  assert.equal((await conditionNode.run(makeCtx({ left: '10', operator: 'lte', right: '9' }))).result, false)
})

test('⑨ condition：contains / regex / empty / notEmpty', async () => {
  assert.equal(
    (await conditionNode.run(makeCtx({ left: '{{msg}}', operator: 'contains', right: 'wor' }, { msg: 'hello world' }))).result,
    true
  )
  assert.equal(
    (await conditionNode.run(makeCtx({ left: 'hello world', operator: 'regex', right: '^h.*d$' }))).result,
    true
  )
  assert.equal((await conditionNode.run(makeCtx({ left: '   ', operator: 'empty' }))).result, true)
  assert.equal((await conditionNode.run(makeCtx({ left: 'x', operator: 'empty', right: 'ignored' }))).result, false, 'empty 忽略右值')
  assert.equal((await conditionNode.run(makeCtx({ left: ' ', operator: 'notEmpty' }))).result, false, '纯空白视为空（left 不能传空串：requireConfig 按缺项拒绝）')
})

test('⑩ condition：未知操作符 / 缺必填配置拒绝', async () => {
  await assert.rejects(
    () => conditionNode.run(makeCtx({ left: '1', operator: 'eval', right: '2' })),
    /未知操作符/
  )
  await assert.rejects(
    () => conditionNode.run(makeCtx({ operator: 'eq' })),
    (err: any) => {
      assert.ok(err instanceof NodeRunError)
      assert.match(err.message, /缺少必填配置：left/)
      return true
    }
  )
})

// ---------------------------------------------------------------------------
// ③ jsonExtract 节点
// ---------------------------------------------------------------------------

test('⑪ jsonExtract：全串引用保类型 + 点路径取值', async () => {
  const vars = { llm1: { payload: { user: { name: 'tom' }, items: [{ title: 'a' }, { title: 'b' }, { noTitle: 1 }] } } }
  const r = await jsonExtractNode.run(makeCtx({ source: '{{llm1.payload}}', path: 'user.name' }, vars))
  assert.deepEqual(r, { value: 'tom' })
  await assert.rejects(
    () => jsonExtractNode.run(makeCtx({ source: '{{llm1.payload}}', path: 'missing.deep' }, vars)),
    (err: any) => {
      assert.ok(err instanceof NodeRunError)
      assert.match(err.message, /取值路径未命中/)
      return true
    }
  )
})

test('⑫ jsonExtract：[*] 通配取数组字段（undefined 项剔除）', async () => {
  const vars = { list: [{ title: 'a' }, { title: 'b' }, { other: 1 }] }
  const r = await jsonExtractNode.run(makeCtx({ source: '{{list}}', path: '[*].title' }, vars))
  assert.deepEqual(r, { values: ['a', 'b'] })
  // 左值非数组拒绝
  await assert.rejects(
    () => jsonExtractNode.run(makeCtx({ source: '{{o}}', path: '[*].x' }, { o: { a: 1 } })),
    (err: any) => {
      assert.match(err.message, /\[\*\] 通配的左值不是数组/)
      return true
    }
  )
  // 缺必填
  await assert.rejects(() => jsonExtractNode.run(makeCtx({ source: '{{x}}' })), /缺少必填配置：path/)
})

// ---------------------------------------------------------------------------
// ④ arrayOps 节点
// ---------------------------------------------------------------------------

const listVars = { list: [{ n: 1, name: 'apple' }, { n: 2, name: '' }, { n: 3, name: 'app-x' }] }

test('⑬ arrayOps filter：关键字匹配字段 / 无关键字过滤空项', async () => {
  const withKw = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'filter', field: 'name', keyword: 'app' }, listVars))
  assert.deepEqual((withKw as any).list.map((i: any) => i.n), [1, 3])
  const noKw = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'filter', field: 'name' }, listVars))
  assert.deepEqual((noKw as any).list.map((i: any) => i.n), [1, 3], '空串字段值被滤除')
})

test('⑭ arrayOps sort/slice/pluck/unique/length', async () => {
  const sorted = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'sort', field: 'n', order: 'asc' }, listVars))
  assert.deepEqual((sorted as any).list.map((i: any) => i.n), [1, 2, 3])
  const desc = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'sort', field: 'n' }, listVars))
  assert.deepEqual((desc as any).list.map((i: any) => i.n), [3, 2, 1], '缺省 order=desc')

  const sliced = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'slice', start: 1, count: 2 }, listVars))
  assert.deepEqual((sliced as any).list.map((i: any) => i.n), [2, 3])

  const plucked = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'pluck', field: 'name' }, listVars))
  assert.deepEqual((plucked as any).list, ['apple', '', 'app-x'])

  const uniq = await arrayOpsNode.run(makeCtx({ source: '{{u}}', op: 'unique' }, { u: ['a', 'a', 'b'] }))
  assert.deepEqual((uniq as any).list, ['a', 'b'])

  const count = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'length' }, listVars))
  assert.deepEqual(count, { count: 3 })
})

test('⑮ arrayOps：参数缺失 / 非数组来源拒绝', async () => {
  await assert.rejects(
    () => arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'sort' }, listVars)),
    (err: any) => {
      assert.ok(err instanceof NodeRunError)
      assert.match(err.message, /sort 需要指定字段名/)
      return true
    }
  )
  await assert.rejects(
    () => arrayOpsNode.run(makeCtx({ source: '{{scalar}}', op: 'length' }, { scalar: 'not-array' })),
    /数组来源不是数组/
  )
  await assert.rejects(() => arrayOpsNode.run(makeCtx({ op: 'length' })), /缺少必填配置：source/)
})
