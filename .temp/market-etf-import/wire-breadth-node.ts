/**
 * 给工作流 40/41 接入市场宽度统计节点：
 * 1. graph 插入 breadth 节点（saveBase → breadth → llm，替换原 saveBase→llm 直连）
 * 2. llm 节点 user prompt 追加「{{breadth.stats}}」市场概览引用
 * 幂等：已有 breadth 节点则跳过 graph 改动；prompt 已含引用则跳过文案改动。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\wire-breadth-node.ts
 */
const BASE = 'http://localhost:3279'

const PROMPT_APPENDIX = '\n全市场ETF宽度概览（统计聚合，红涨绿跌）：\n{{breadth.stats}}\n'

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

    let graphChanged = false
    // 1. graph 插入 breadth 节点
    if (!nodes.some(n => n.id === 'breadth')) {
      nodes.push({
        id: 'breadth',
        name: '市场宽度统计',
        type: 'marketBreadth',
        config: { direction: 'pan_market', topN: 10 },
        position: { x: (llm?.position?.x ?? 440) - 110, y: (llm?.position?.y ?? 0) + 160 }
      })
      const direct = edges.filter(e => e.source === 'saveBase' && e.target === 'llm')
      for (const e of direct) e.target = 'breadth'
      edges.push({ id: 'e_breadth_llm', source: 'breadth', target: 'llm' })
      graphChanged = true
    }

    // 2. llm prompt 追加市场概览引用
    let promptChanged = false
    if (llm && !String(llm.config.user).includes('{{breadth.stats}}')) {
      llm.config.user = String(llm.config.user) + PROMPT_APPENDIX
      promptChanged = true
    }

    if (!graphChanged && !promptChanged) {
      console.log(`#${id} ${def.name}: 已接入，跳过`)
      continue
    }
    await api('/api/workflow/update', { id, name: def.name, description: def.description, nodes, edges, settings: def.settings, enabled: def.enabled }, token)
    console.log(`#${id} ${def.name}: breadth节点=${graphChanged ? '已插入' : '已存在'}，prompt引用=${promptChanged ? '已追加' : '已存在'}`)
  }
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
