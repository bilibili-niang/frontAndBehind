/**
 * 工作流 42 三段 pull 切 useSubscription 动态口径（删静态 sources JSON）。
 * 幂等。运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\switch-dynamic-pull.ts
 */
const BASE = 'http://localhost:3279'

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

  const def = await api('/api/workflow/detail?id=42', undefined, token)
  const nodes: any[] = def.nodes || []
  const pulls = nodes.filter(n => n.type === 'marketPull')
  const need = pulls.filter(n => n.config.useSubscription !== true)
  if (!need.length) {
    console.log('#42 三段 pull 已全部 useSubscription，跳过')
    return
  }
  for (const n of need) {
    n.config.useSubscription = true
    delete n.config.sources
  }
  await api('/api/workflow/update', { id: 42, name: def.name, description: def.description, nodes, edges: def.edges, settings: def.settings, enabled: def.enabled }, token)
  console.log(`#42 ${need.length} 段 pull 已切 useSubscription 动态口径（${pulls.map(n => n.id).join('、')}）`)
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
