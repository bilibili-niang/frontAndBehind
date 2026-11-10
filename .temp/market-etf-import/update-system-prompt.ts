/**
 * 更新工作流 40/41 的 llm system prompt：邮件正文禁止客套称呼（「尊敬的投资者」等），
 * 开头直接进入研判内容。幂等：已含约束则跳过。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\update-system-prompt.ts
 */
const BASE = 'http://localhost:3279'
const RULE_LINE = '7. html 正文禁止客套称呼与开场白（如「尊敬的投资者」「亲爱的用户」等），第一行直接输出研判内容（如【XX方向盘面研判（日期）】）。'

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

  for (const id of [40, 41]) {
    const def = await api(`/api/workflow/detail?id=${id}`, undefined, token)
    const nodes: any[] = def.nodes || []
    const llm = nodes.find(n => n.id === 'llm')
    if (!llm) throw new Error(`#${id} 无 llm 节点`)
    if (String(llm.config.system).includes('禁止客套称呼')) {
      console.log(`#${id}: system 已含约束，跳过`)
      continue
    }
    llm.config.system = String(llm.config.system).trimEnd() + '\n' + RULE_LINE
    await api('/api/workflow/update', { id, name: def.name, description: def.description, nodes, edges: def.edges, settings: def.settings, enabled: def.enabled }, token)
    console.log(`#${id} ${def.name}: system prompt 已加格式约束`)
  }
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
