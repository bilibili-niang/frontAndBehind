/**
 * Workflow 图校验/拓扑排序单测（2026-10-19 S3）
 */
// 首行加载 reflect-metadata：导入链会级联加载装饰器模型（BlogArticle 等 content 列靠
// design:type 自动推断），元数据晚于装饰器执行会让 sequelize-typescript 抛
// "Specified type of property 'content' cannot be automatically resolved"（2026-10-27 修复）
import 'reflect-metadata'
import assert from 'node:assert/strict'
import test from 'node:test'
// 2026-10-27 改 @/ 别名导入：原相对路径把 app 源码以第二 specifier 重复加载，
// sequelize-typescript 装饰器在双实例下抛 "Specified type of property 'content'"（全仓测试惯例即别名导入）
import { validateGraph, topoSort } from '@/service/Workflow/graph'
import type { WorkflowNodeConfig, WorkflowEdgeConfig } from '@/schema/workflow/WorkflowDefinition'

const node = (id: string, type: string, config: Record<string, any> = {}): WorkflowNodeConfig => ({
  id,
  type,
  position: { x: 0, y: 0 },
  config
})
const edge = (source: string, target: string, sourceHandle?: string): WorkflowEdgeConfig => ({
  id: `${source}->${target}`,
  source,
  target,
  sourceHandle
})

test('合法图：单 start + 线性链通过校验，拓扑序正确', () => {
  const nodes = [node('a', 'start', { inputDefs: 'x' }), node('b', 'template', { text: '1' }), node('c', 'output', { mapping: '' })]
  const edges = [edge('a', 'b'), edge('b', 'c')]
  const check = validateGraph(nodes, edges)
  assert.deepEqual(topoSort(check), ['a', 'b', 'c'])
})

test('多个 start 拒绝', () => {
  const nodes = [node('a', 'start', { inputDefs: 'x' }), node('b', 'start', { inputDefs: 'x' })]
  assert.throws(() => validateGraph(nodes, []), /开始.*节点/)
})

test('成环拒绝并列出成环节点', () => {
  const nodes = [
    node('a', 'start', { inputDefs: 'x' }),
    node('b', 'template', { text: '1' }),
    node('c', 'template', { text: '2' })
  ]
  const edges = [edge('a', 'b'), edge('b', 'c'), edge('c', 'b')]
  try {
    validateGraph(nodes, edges)
    assert.fail('应当抛错')
  } catch (e: any) {
    assert.match(e.message, /环/)
    assert.match(e.message, /b/)
  }
})

test('LLM 节点未选通道拒绝 / 边端点不存在拒绝', () => {
  const nodes = [node('a', 'start', { inputDefs: 'x' }), node('l', 'llm', { user: 'hi' })]
  assert.throws(() => validateGraph(nodes, []), /未选择通道/)
  const nodes2 = [node('a', 'start', { inputDefs: 'x' })]
  assert.throws(() => validateGraph(nodes2, [edge('a', 'ghost')]), /端点不存在/)
})

test('菱形分支拓扑序：汇聚点在两支之后', () => {
  const nodes = [
    node('s', 'start', { inputDefs: 'x' }),
    node('cond', 'condition', { left: '{{s.x}}', operator: 'eq', right: '1' }),
    node('t1', 'template', { text: 'a' }),
    node('f1', 'template', { text: 'b' }),
    node('out', 'output', { mapping: '' })
  ]
  const edges = [edge('s', 'cond'), edge('cond', 't1', 'true'), edge('cond', 'f1', 'false'), edge('t1', 'out'), edge('f1', 'out')]
  const order = topoSort(validateGraph(nodes, edges))
  assert.ok(order.indexOf('out') > order.indexOf('t1'))
  assert.ok(order.indexOf('out') > order.indexOf('f1'))
})
