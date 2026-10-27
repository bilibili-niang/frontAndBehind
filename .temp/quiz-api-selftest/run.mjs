// AiQuiz API 全链路自测（本地 dev 3279）：start → 10×(next+answer) → analyze → detail → 幂等/限频/429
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 1. start
const s = await post('/start', { theme: 'persona', nickname: '自测机器人' })
check('start 创建会话', s.json?.success === true && /^[0-9a-f]{32}$/.test(s.json?.data?.id), JSON.stringify(s.json?.data)?.slice(0, 80))
const { id, ownerToken: token } = s.json.data

// 2. 异常路径：伪造 token / 坏 id
const bad = await post(`/${'0'.repeat(32)}/next`, null, 'f'.repeat(32))
check('伪造凭证 404', bad.status === 404 && bad.json?.success === false, `http:${bad.status}`)

// 3. 逐题 next+answer（next 限频 60s/30 次不会挡 10 次；answer 无限频）
for (let i = 0; i < 10; i++) {
  const n = await post(`/${id}/next`, null, token)
  if (!n.json?.success) {
    check(`next#${i + 1}`, false, n.json?.msg)
    break
  }
  if (n.json.data.done) break
  check(`next#${i + 1} 出题`, n.json.data.index === i && n.json.data.options.length === 4)
  const a = await post(`/${id}/answer`, { index: i, choice: i % 4 }, token)
  check(`answer#${i + 1}`, a.json?.data?.finished === (i === 9))
  await sleep(300)
}

// 4. 幂等：重复 answer 同 index 覆盖
const dup = await post(`/${id}/answer`, { index: 0, choice: 2 }, token)
check('answer 同 index 幂等覆盖', dup.json?.success === true)

// 5. analyze
const an = await post(`/${id}/analyze`, null, token)
const dims = an.json?.data?.dimensions
check('analyze 出报告', an.json?.success === true && dims?.length >= 3 && !!an.json.data.title && !!an.json.data.summary, `${dims?.length} 维度 title=${an.json?.data?.title}`)

// 6. analyze 幂等（重复触发返回同一结果；语义比较——DB 行与 HTTP 响应的 JSON 键序不同，stringify 比较必偶发假阴性）
const an2 = await post(`/${id}/analyze`, null, token)
const norm = (x) => JSON.stringify(x?.data ? { title: x.data.title, dims: x.data.dimensions.map((d) => [d.name, d.score, d.comment]), summary: x.data.summary } : null)
check('analyze 幂等（同结果）', an2.json?.success === true && norm(an) === norm(an2))

// 7. detail 恢复（刷新恢复链路）
const d = await fetch(`${BASE}/${id}`, { headers: { 'x-quiz-token': token } }).then((r) => r.json())
check('detail 会话恢复', d?.data?.analysis?.title === an.json.data.title && d.data.questions.length === 10 && d.data.answers.length === 10)

// 8. 未知主题 / 非法选项
const badTheme = await post('/start', { theme: 'nope' })
check('未知主题 400', badTheme.status === 400, `http:${badTheme.status}`)
const badChoice = await post(`/${id}/answer`, { index: 0, choice: 9 }, token)
check('选项越界 400', badChoice.status === 400)

// 9. IP 限频：start 连发 6 次（60s/5 次），第 6 次 429
let rateHit = false
for (let i = 0; i < 6; i++) {
  const r = await post('/start', { theme: 'persona' })
  if (r.status === 429) {
    rateHit = true
    break
  }
  await sleep(200)
}
check('start IP 限频 429', rateHit)

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} green`)
process.exit(results.every((r) => r.ok) ? 0 : 1)
