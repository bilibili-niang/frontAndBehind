/**
 * 触发工作流一轮真实运行并盯到结束（验证邮件节点真实发信）。
 * 触发 definitionId=40（科技方向，基金/股票），轮询 run 状态至 success/failed，
 * 打印全部步骤状态与 mailSend 节点的实际发信输出。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-mail-debug\trigger-and-watch.ts
 */
const BASE = 'http://localhost:3279'
const DEF_ID = Number(process.argv[2] || 40)
const MAX_WAIT_MS = 5 * 60 * 1000

async function api(path: string, body?: any, token?: string) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token, 'Blade-Auth': token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const json = await res.json()
  if (!json.success) throw new Error(`${path} 失败: ${json.msg}`)
  return json.data
}

async function main() {
  const login = await api('/api/user/login', { userName: 'icestone', password: 'icestone233' })
  const token = login.token

  const started = await api('/api/workflow/run', { definitionId: DEF_ID }, token)
  const runId = started.runId ?? started.id
  console.log(`工作流 #${DEF_ID} 已触发，runId=${runId}，轮询中...`)

  const deadline = Date.now() + MAX_WAIT_MS
  let detail: any = null
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 8000))
    detail = await api(`/api/workflow/run/detail?runId=${runId}`, undefined, token)
    if (detail.status === 'success' || detail.status === 'failed' || detail.status === 'cancelled') break
    process.stdout.write(`  状态 ${detail.status}...`)
  }

  console.log(`\n最终状态: ${detail.status}`)
  if (detail.error) console.log('run 错误:', detail.error)
  for (const s of detail.steps || []) {
    console.log(`  [${s.status}] ${s.nodeName}(${s.nodeType})${s.error ? ' ✗ ' + s.error : ''}`)
    if (s.nodeType === 'mailSend') console.log('    发信输出:', JSON.stringify(s.output))
    if (s.nodeType === 'llm') console.log('    LLM 输出头部:', JSON.stringify(s.output).slice(0, 120))
  }
  const mailStep = (detail.steps || []).find((s: any) => s.nodeType === 'mailSend')
  console.log(mailStep ? `\n邮件已发送: ${JSON.stringify(mailStep.output)}` : '\n⚠️ 未执行到邮件节点')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
