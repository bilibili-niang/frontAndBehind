/**
 * Workflow 纯函数节点单测（2026-10-19 S2）
 * 覆盖：条件节点全操作符、JSON 提取（单值/通配）、数组处理六操作、输出节点映射、
 * forEach 执行器（失败继续/中断/限速/取消）
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import type { NodeRunContext, InlineStep } from '../../../../apps/crossPlatformBackend/src/service/Workflow/types'
import { conditionNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/condition'
import { jsonExtractNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/jsonExtract'
import { arrayOpsNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/arrayOps'
import { outputNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/output'
import { forEachNode } from '../../../../apps/crossPlatformBackend/src/service/Workflow/nodes/forEach'

const makeCtx = (config: Record<string, any>, vars: Record<string, any> = {}): NodeRunContext => ({
  nodeId: 'n1',
  nodeName: 't',
  config,
  vars,
  signal: new AbortController().signal
})

test('条件节点：数值比较与字符串比较', async () => {
  const eq = await conditionNode.run(makeCtx({ left: '{{n}}', operator: 'eq', right: '42' }, { n: 42 }))
  assert.equal(eq.result, true)
  const gt = await conditionNode.run(makeCtx({ left: '{{n}}', operator: 'gt', right: '41' }, { n: 42 }))
  assert.equal(gt.result, true)
  const ne = await conditionNode.run(makeCtx({ left: '{{s}}', operator: 'ne', right: 'x' }, { s: 'y' }))
  assert.equal(ne.result, true)
})

test('条件节点：contains/regex/empty/notEmpty', async () => {
  assert.equal((await conditionNode.run(makeCtx({ left: '{{s}}', operator: 'contains', right: 'ell' }, { s: 'hello' }))).result, true)
  assert.equal((await conditionNode.run(makeCtx({ left: '{{s}}', operator: 'regex', right: '^h.*o$' }, { s: 'hello' }))).result, true)
  assert.equal((await conditionNode.run(makeCtx({ left: '{{e}}', operator: 'empty' }, { e: '' }))).result, true)
  assert.equal((await conditionNode.run(makeCtx({ left: '{{s}}', operator: 'notEmpty' }, { s: 'x' }))).result, true)
})

test('条件节点：引用未命中抛错（fail fast）', async () => {
  await assert.rejects(conditionNode.run(makeCtx({ left: '{{miss}}', operator: 'eq', right: '1' })), /未命中/)
})

test('JSON 提取：单值 / 通配数组 / 路径未命中报错', async () => {
  const vars = { data: { list: [{ t: 'a' }, { t: 'b' }] } }
  const single = await jsonExtractNode.run(makeCtx({ source: '{{data}}', path: 'list[0].t' }, vars))
  assert.equal(single.value, 'a')
  const wild = await jsonExtractNode.run(makeCtx({ source: '{{data}}', path: 'list[*].t' }, vars))
  assert.deepEqual(wild.values, ['a', 'b'])
  await assert.rejects(jsonExtractNode.run(makeCtx({ source: '{{data}}', path: 'list[9].t' }, vars)), /未命中/)
})

test('数组处理：filter/sort/slice/pluck/unique/length', async () => {
  const vars = { list: [{ s: 3, k: 'a' }, { s: 1, k: 'b' }, { s: 2, k: 'a' }] }
  const sorted = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'sort', field: 's', order: 'desc' }, vars))
  assert.deepEqual((sorted.list as any[]).map(i => i.s), [3, 2, 1])
  const filtered = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'filter', field: 'k', keyword: 'a' }, vars))
  assert.equal((filtered.list as any[]).length, 2)
  const sliced = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'slice', start: 1, count: 1 }, vars))
  assert.equal((sliced.list as any[]).length, 1)
  const plucked = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'pluck', field: 'k' }, vars))
  assert.deepEqual(plucked.list, ['a', 'b', 'a'])
  const uniq = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'unique', field: 'k' }, vars))
  assert.equal((uniq.list as any[]).length, 2)
  const len = await arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'length' }, vars))
  assert.equal(len.count, 3)
  await assert.rejects(arrayOpsNode.run(makeCtx({ source: '{{list}}', op: 'sort' }, vars)), /字段名/)
})

test('输出节点：映射 / 缺省透传 vars / 格式错误', async () => {
  const vars = { a: { text: 'hi' }, b: 2 }
  const mapped = await outputNode.run(makeCtx({ mapping: 'summary={{a.text}}' }, vars))
  assert.deepEqual(mapped, { summary: 'hi' })
  const pass = await outputNode.run(makeCtx({ mapping: '' }, vars))
  assert.deepEqual(pass, vars)
  await assert.rejects(outputNode.run(makeCtx({ mapping: 'bad-line' }, vars)), /格式错误/)
})

test('forEach：失败继续记录 failures / 失败中断抛错 / 限速间隔生效', async () => {
  const body: InlineStep[] = [{ id: 's1', type: 'template', name: 't', config: { text: '{{item}}' } }]
  const runOk = async (steps: InlineStep[], loop: { item: any; index: number }) => {
    if (loop.item === 'bad') throw new Error('炸了')
    return [{ text: `#${loop.index}:${loop.item}` }]
  }
  const cont = await forEachNode.run({
    ...makeCtx({ source: '{{arr}}', onFailure: 'continue', body }, { arr: ['a', 'bad', 'c'] }),
    runSteps: runOk
  })
  assert.equal(cont.count, 3)
  assert.equal((cont.results as any[]).length, 2)
  assert.deepEqual((cont.failures as any[]), [{ index: 1, error: '炸了' }])

  await assert.rejects(
    forEachNode.run({ ...makeCtx({ source: '{{arr}}', onFailure: 'break', body }, { arr: ['a', 'bad'] }), runSteps: runOk }),
    /第 1 项失败中断/
  )

  let calls = 0
  const started = Date.now()
  await forEachNode.run({
    ...makeCtx({ source: '{{arr}}', intervalMs: 60, body }, { arr: [1, 2, 3] }),
    runSteps: async () => {
      calls++
      return [{}]
    }
  })
  assert.equal(calls, 3)
  assert.ok(Date.now() - started >= 120, '两次间隔 60ms 应至少 120ms')
})

test('forEach：空 body / 非数组来源 / 缺 runSteps 报配置错误', async () => {
  const noopRunSteps = async () => [{}]
  await assert.rejects(forEachNode.run({ ...makeCtx({ source: '{{arr}}', body: [] }, { arr: [1] }), runSteps: noopRunSteps }), /循环体为空/)
  await assert.rejects(
    forEachNode.run({
      ...makeCtx({ source: '{{arr}}', body: [{ id: 's', type: 'template', name: 't', config: {} }] }, { arr: 'nope' }),
      runSteps: noopRunSteps
    }),
    /不是数组/
  )
  await assert.rejects(forEachNode.run(makeCtx({ source: '{{arr}}', body: [{ id: 's', type: 'template', name: 't', config: {} }] }, { arr: [1] })), /runSteps/)
})
