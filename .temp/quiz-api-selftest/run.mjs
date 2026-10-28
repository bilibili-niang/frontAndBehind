// AiQuiz API 全链路自测（本地 dev 3279）—— 整卷模式（2026-10-28 设计变更）
// start（同步出 10 题）→ answerAll 批量提交 → analyze → detail → 异常路径 → 限频
const BASE = 'http://localhost:3279/api/ai-quiz'
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}
const post = async (path, body, token) => {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'x-quiz-token': token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  return { status: res.status, json: await res.json().catch(() => null) }
}

// 1. start（整卷生成，同步 ~30s）
const s = await post('/start', { theme: 'persona', nickname: '自测机器人' })
const qs = s.json?.data?.questions
check('start 整卷生成 10 题', s.json?.success === true && qs?.length === 10 && qs.every((q) => q.options?.length === 4),
  `题数:${qs?.length} 首题:${qs?.[0]?.question?.slice(0, 20)}`)
const { id, ownerToken: token } = s.json.data

// 2. 异常路径：伪造凭证
const bad = await post(`/${'0'.repeat(32)}/answers`, { answers: [] }, 'f'.repeat(32))
check('伪造凭证 404', bad.status === 404, `http:${bad.status}`)

// 3. 批量提交答案（全选 A）
const answers = qs.map((q) => ({ index: q.index, choice: 0 }))
const a = await post(`/${id}/answers`, { answers }, token)
check('answerAll 批量提交 finished', a.json?.data?.finished === true)

// 4. 数量不完整拒绝
const short = await post(`/${id}/answers`, { answers: answers.slice(0, 3) }, token)
check('答案数量不完整 400', short.status === 400, short.json?.msg)

// 5. 重复题目拒绝
const dup = await post(`/${id}/answers`, { answers: [answers[0], answers[0]] }, token)
check('重复题目 400', dup.status === 400)

// 6. analyze + 幂等
const an = await post(`/${id}/analyze`, null, token)
check('analyze 出报告', an.json?.success === true && an.json?.data?.dimensions?.length >= 3, `title=${an.json?.data?.title}`)
const an2 = await post(`/${id}/analyze`, null, token)
const norm = (x) => JSON.stringify(x?.data ? { t: x.data.title, s: x.data.summary } : null)
check('analyze 幂等', norm(an) === norm(an2))

// 7. detail 恢复
const d = await fetch(`${BASE}/${id}`, { headers: { 'x-quiz-token': token } }).then((r) => r.json())
check('detail 恢复完整', d?.data?.questions?.length === 10 && d.data.answers?.length === 10 && !!d.data.analysis)

// 8. 未知主题 / 选项越界
const badTheme = await post('/start', { theme: 'nope' })
check('未知主题 400', badTheme.status === 400)
const badChoice = await post(`/${id}/answers`, { answers: qs.map((q) => ({ index: q.index, choice: 9 })) }, token)
check('选项越界 400', badChoice.status === 400)

// 9. start IP 限频（60s/5 次；本脚本只 start 一次 + badTheme 一次 = 2，手动补 4 次）
let rateHit = false
for (let i = 0; i < 4; i++) {
  const r = await post('/start', { theme: 'persona' })
  if (r.status === 429) {
    rateHit = true
    break
  }
  await new Promise((r) => setTimeout(r, 300))
}
check('start IP 限频 429', rateHit)

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} green`)
process.exit(results.every((r) => r.ok) ? 0 : 1)
