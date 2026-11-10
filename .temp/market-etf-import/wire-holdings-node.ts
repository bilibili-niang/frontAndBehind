/**
 * 工作流 40/41 接入关注标的持仓穿透节点：breadth → holdings → llm（幂等），
 * 并给 llm prompt 追加「{{holdings.stats}}」持仓穿透引用。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\wire-holdings-node.ts
 */
const BASE = 'http://localhost:3279'
const PROMPT_APPENDIX = '\n关注标的持仓穿透（季报前十大 + 持仓股当日表现，重点研判依据）：\n{{holdings.stats}}\n'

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
    const edges: any[] = def.edges || []
    const llm = nodes.find(n => n.id === 'llm')
    const breadth = nodes.find(n => n.id === 'breadth')
    if (!llm || !breadth) throw new Error(`#${id} 缺 llm/breadth 节点（先跑 wire-breadth-node.ts）`)

    let graphChanged = false
    if (!nodes.some(n => n.id === 'holdings')) {
      nodes.push({
        id: 'holdings',
        name: '关注标的持仓穿透',
        type: 'marketWatchedHoldings',
        config: { topShow: 5 },
        position: { x: (breadth.position?.x ?? 330) + 110, y: (breadth.position?.y ?? 160) + 160 }
      })
      const direct = edges.filter(e => e.source === 'breadth' && e.target === 'llm')
      for (const e of direct) e.target = 'holdings'
      edges.push({ id: 'e_holdings_llm', source: 'holdings', target: 'llm' })
      graphChanged = true
    }

    let promptChanged = false
    if (llm && !String(llm.config.user).includes('{{holdings.stats}}')) {
      llm.config.user = String(llm.config.user) + PROMPT_APPENDIX
      promptChanged = true
    }

    if (!graphChanged && !promptChanged) {
      console.log(`#${id} ${def.name}: 已接入，跳过`)
      continue
    }
    await api('/api/workflow/update', { id, name: def.name, description: def.description, nodes, edges, settings: def.settings, enabled: def.enabled }, token)
    console.log(`#${id} ${def.name}: holdings节点=${graphChanged ? '已插入' : '已存在'}，prompt引用=${promptChanged ? '已追加' : '已存在'}`)
  }
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
