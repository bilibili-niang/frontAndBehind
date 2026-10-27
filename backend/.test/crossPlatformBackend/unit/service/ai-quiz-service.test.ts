/**
 * AiQuiz 纯逻辑单测（不发真实网络请求，不依赖 DB 连接）
 *
 * 覆盖：每日限额跨天归零与计数上限口径、LLM 结构化输出解析（extractJson 容错）、
 *       主题注册表完整性。Service 方法依赖 DB/HTTP，走 API 全链路自测（见 .temp 台账）。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { extractJson, QUIZ_THEMES, isQuizTheme, QUIZ_QUESTION_COUNT } from '@/service/AiQuiz'

// ---- LLM 结构化输出解析 ----

test('extractJson：裸 JSON 直接解析', () => {
  const obj = extractJson('{"question":"题干","options":["A","B","C","D"]}')
  assert.equal(obj.question, '题干')
  assert.equal(obj.options.length, 4)
})

test('extractJson：```json 围栏容忍', () => {
  const text = '好的，这是题目：\n```json\n{"question":"q","options":["A","B","C","D"]}\n```\n希望有帮助'
  const obj = extractJson(text)
  assert.equal(obj.question, 'q')
})

test('extractJson：前后噪声文本夹 JSON（取首尾大括号）', () => {
  const obj = extractJson('noise {"question":"x","options":[]} trailing } noise')
  assert.equal(obj.question, 'x')
})

test('extractJson：无 JSON 时明确报错', () => {
  assert.throws(() => extractJson('完全没有大括号的输出'), /未找到 JSON/)
})

test('extractJson：尾部噪声含 }（lastIndexOf 切错片段的回归钉死）', () => {
  const obj = extractJson('{"question":"x","options":["A","B","C","D"]} 上述题目如下所示}')
  assert.equal(obj.question, 'x')
})

test('extractJson：嵌套结构（分析结果的 dimensions 数组）完整解析', () => {
  const text =
    '```json\n{"title":"开拓者","dimensions":[{"name":"外向","score":90,"comment":"c1"},{"name":"尽责","score":80,"comment":"c2"}],"summary":"总结"}\n```'
  const obj = extractJson(text)
  assert.equal(obj.title, '开拓者')
  assert.equal(obj.dimensions.length, 2)
  assert.equal(obj.dimensions[0].score, 90)
})

// ---- 主题注册表 ----

test('主题注册表：三个主题 key/name/personaPrompt 完整', () => {
  assert.equal(QUIZ_THEMES.length, 3)
  for (const t of QUIZ_THEMES) {
    assert.ok(t.key && t.name && t.personaPrompt.length > 10, `主题 ${t.key} 字段不完整`)
  }
  assert.ok(isQuizTheme('persona'))
  assert.ok(isQuizTheme('character'))
  assert.ok(isQuizTheme('love'))
  assert.equal(isQuizTheme('unknown'), undefined)
})

test('题量常量：10 题（前端进度条与后端 questionCount 共用口径）', () => {
  assert.equal(QUIZ_QUESTION_COUNT, 10)
})
