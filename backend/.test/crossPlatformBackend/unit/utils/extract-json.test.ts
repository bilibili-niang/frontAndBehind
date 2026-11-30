/**
 * Workflow/utils/extractJson 单元测试（LLM 输出 JSON 容错）
 *
 * 背景（2026-11-30）：切换到小米 MiMo 后，模型偶发在 JSON 主体后附带尾随文字
 * （如 "…}\n以上仅供参考"），导致裸 JSON.parse 抛
 * "Unexpected non-whitespace character after JSON at position N"。
 * 新闻聚合研判 10:00 success、10:15 failed 即此间歇性问题。
 *
 * 本工具从 service/AiQuiz/extractJson 移植成熟范式：容忍 ```json 围栏、前后噪声、
 * 尾随文字含 } 的情况（首个合法 JSON 片段即采纳）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/utils/extract-json.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { extractJson } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/extractJson'

test('① 纯 JSON 对象正常解析', () => {
  assert.deepEqual(extractJson('{"impacts":[{"impact":"high"}]}'), {
    impacts: [{ impact: 'high' }]
  })
})

test('② ```json 围栏包裹', () => {
  const text = '```json\n{"impacts":[]}\n```'
  assert.deepEqual(extractJson(text), { impacts: [] })
})

test('③ 前后噪声 + 尾随文字（mimo 本次报错场景）', () => {
  const text = '好的，分析结果如下：\n{"impacts":[{"impact":"medium","direction":"利好"}]}\n以上仅供参考。'
  assert.deepEqual(extractJson(text), { impacts: [{ impact: 'medium', direction: '利好' }] })
})

test('④ 尾随文字含 } 不切出非法片段（2026-10-28 教训回归）', () => {
  // lastIndexOf('}') 会切到尾随文字的 }，必须逐次尝试首个合法 JSON 片段
  const text = '{"a":1} 说明：此处 } 是对上面 } 的补充说明'
  assert.deepEqual(extractJson(text), { a: 1 })
})

test('⑤ 前置说明含 { 但非 JSON 时跳过', () => {
  const text = '格式形如 {impacts} 的结果：{"impacts":[]}'
  assert.deepEqual(extractJson(text), { impacts: [] })
})

test('⑥ 无 JSON 抛出明确错误', () => {
  assert.throws(() => extractJson('纯文本，没有 JSON'), /未找到 JSON/)
})

test('⑦ 嵌套对象/数组完整保留', () => {
  const text = '{"impacts":[{"targets":["600519","板块A"],"events":["新闻1","新闻2"]}],"meta":{"n":2}}'
  assert.deepEqual(extractJson(text), {
    impacts: [{ targets: ['600519', '板块A'], events: ['新闻1', '新闻2'] }],
    meta: { n: 2 }
  })
})
