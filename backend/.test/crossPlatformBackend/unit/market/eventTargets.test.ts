/**
 * extractTargetCodes 行级快照提取单测（2026-11-16 审查修复 #1）
 *
 * 纯函数零依赖（不连库）；覆盖：板块+代码混排提取、去重、非数组空输入、
 * 每行独立提取（跨事件污染修复的口径根——两行各自只拿到自己的代码）。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm exec tsx --test ../../.test/crossPlatformBackend/unit/market/eventTargets.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractTargetCodes } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/eventTargets'

test('板块名与代码混排：只提取 6 位代码', () => {
  assert.deepEqual(extractTargetCodes(['半导体', '588000', '红利低波ETF 512890']), ['588000', '512890'])
})

test('重复代码去重、保持首次出现顺序', () => {
  assert.deepEqual(extractTargetCodes(['512890', '512890', '513100']), ['512890', '513100'])
})

test('非数组 / 无代码 / 数组含杂项 → 空或仅有效部分', () => {
  assert.deepEqual(extractTargetCodes(null), [])
  assert.deepEqual(extractTargetCodes('588000'), [])
  assert.deepEqual(extractTargetCodes(['中性', '无代码']), [])
  // 数字形态的 6 位代码同样提取（LLM 可能输出数字），null 跳过
  assert.deepEqual(extractTargetCodes([null, 123456, 'sz513100']), ['123456', '513100'])
})

test('行级独立提取（污染修复口径根）：两行各自只拿到自己的代码', () => {
  const rowA = extractTargetCodes(['511260', '512890']) // 债券行
  const rowB = extractTargetCodes(['588000', '513100']) // 科技行
  assert.deepEqual(rowA, ['511260', '512890'])
  assert.deepEqual(rowB, ['588000', '513100'])
  // 修复前的行为 = 并集塞进两行；行级口径下不得出现对方代码
  assert.ok(!rowA.includes('588000') && !rowB.includes('512890'))
})

test('文本内嵌代码（标题形态）也能提取', () => {
  assert.deepEqual(extractTargetCodes(['央行降准利好512890红利低波']), ['512890'])
})
