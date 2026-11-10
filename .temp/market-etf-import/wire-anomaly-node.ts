/**
 * 工作流 42 尾部挂市场异动监控节点：save_pan → anomaly → output（幂等）。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\wire-anomaly-node.ts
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
  const edges: any[] = def.edges || []

  if (nodes.some(n => n.id === 'anomaly')) {
    console.log('#42 已有 anomaly 节点，跳过')
    return
  }
  const output = nodes.find(n => n.type === 'output')
  if (!output) throw new Error('#42 无 output 节点')

  nodes.push({
    id: 'anomaly',
    name: '市场异动监控',
    type: 'marketAnomalyMonitor',
    config: {},
    position: { x: (output.position?.x ?? 1100) - 110, y: (output.position?.y ?? 0) + 160 }
  })
  // save_pan（id=save）→ anomaly → output：替换原 save→output 直连
  const direct = edges.filter(e => e.source === 'save' && e.target === output.id)
  for (const e of direct) e.target = 'anomaly'
  edges.push({ id: 'e_anomaly_out', source: 'anomaly', target: output.id })

  await api('/api/workflow/update', { id: 42, name: def.name, description: def.description, nodes, edges, settings: def.settings, enabled: def.enabled }, token)
  console.log('#42 异动监控节点已接入（save → anomaly → output）')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
